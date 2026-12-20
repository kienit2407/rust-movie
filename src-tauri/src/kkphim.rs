use std::{
    collections::HashMap,
    sync::{Arc, RwLock},
    time::{Duration, Instant},
};

use reqwest::Client;
use serde_json::Value;
use tokio::time::sleep;

use crate::{
    error::AppError,
    models::{
        normalize_image_url, EpisodeItem, EpisodeServer, FilterQuery, HlsVariant, MovieDetail,
        MovieListResponse, MovieSummary, Pagination, TaxonomyItem,
    },
};

const CACHE_TTL: Duration = Duration::from_secs(120);
const CACHE_MAX: usize = 200;

#[derive(Clone)]
struct CacheEntry {
    value: Value,
    inserted_at: Instant,
}

pub struct KkPhimClient {
    http: Client,
    base_url: String,
    cache: Arc<RwLock<HashMap<String, CacheEntry>>>,
}

impl KkPhimClient {
    pub fn new() -> Result<Self, AppError> {
        let http = Client::builder()
            .timeout(Duration::from_secs(30))
            .user_agent("LiquidPhimDesktop/1.0")
            .build()
            .map_err(AppError::Http)?;
        Ok(Self {
            http,
            base_url: "https://phimapi.com".to_string(),
            cache: Arc::new(RwLock::new(HashMap::new())),
        })
    }

    pub async fn clear_cache(&self) -> usize {
        let mut cache = self.cache.write().unwrap();
        let n = cache.len();
        cache.clear();
        n
    }

    pub async fn cache_len(&self) -> usize {
        self.cache.read().unwrap().len()
    }

    async fn get_json_cached(&self, url: &str) -> Result<Value, AppError> {
        if let Some(entry) = self.cache.read().unwrap().get(url) {
            if entry.inserted_at.elapsed() < CACHE_TTL {
                return Ok(entry.value.clone());
            }
        }
        let mut last_err = None;
        let mut value = None;
        for attempt in 1..=3u32 {
            match self.http.get(url).send().await {
                Ok(resp) if resp.status().is_server_error() => {
                    last_err = Some(AppError::Api(format!("HTTP {}", resp.status())))
                }
                Ok(resp) => match resp.error_for_status() {
                    Ok(ok) => match ok.json::<Value>().await {
                        Ok(v) => {
                            value = Some(v);
                            break;
                        }
                        Err(e) => last_err = Some(AppError::Http(e)),
                    },
                    Err(e) => last_err = Some(AppError::Http(e)),
                },
                Err(e) => last_err = Some(AppError::Http(e)),
            }
            sleep(Duration::from_millis(500 * attempt as u64)).await;
        }
        let value = match value {
            Some(v) => v,
            None => return Err(last_err.unwrap_or_else(|| AppError::Api("request failed".into()))),
        };
        {
            let mut cache = self.cache.write().unwrap();
            cache.retain(|_, e| e.inserted_at.elapsed() < CACHE_TTL);
            if cache.len() >= CACHE_MAX {
                if let Some(oldest) = cache
                    .iter()
                    .min_by_key(|(_, e)| e.inserted_at)
                    .map(|(k, _)| k.clone())
                {
                    cache.remove(&oldest);
                }
            }
            cache.insert(url.to_string(), CacheEntry { value: value.clone(), inserted_at: Instant::now() });
        }
        Ok(value)
    }

    pub async fn get_latest_movies(&self, page: u32, limit: u32) -> Result<MovieListResponse, AppError> {
        let url = format!("{}/danh-sach/phim-moi-cap-nhat-v3?page={page}&limit={limit}", self.base_url);
        let val = self.get_json_cached(&url).await?;
        parse_movie_list_value(&val)
    }

    pub async fn get_movie_detail(&self, slug: &str) -> Result<MovieDetail, AppError> {
        let url = format!("{}/phim/{}", self.base_url, encode_path_segment(slug));
        let val = self.get_json_cached(&url).await?;
        parse_movie_detail_value(&val)
    }

    pub async fn get_genres(&self) -> Result<Vec<TaxonomyItem>, AppError> {
        let val = self.get_json_cached(&format!("{}/the-loai", self.base_url)).await?;
        Ok(parse_taxonomy_list_value(&val))
    }

    pub async fn get_countries(&self) -> Result<Vec<TaxonomyItem>, AppError> {
        let val = self.get_json_cached(&format!("{}/quoc-gia", self.base_url)).await?;
        Ok(parse_taxonomy_list_value(&val))
    }

    pub async fn get_movies_by_filter(
        &self,
        filter_type: &str,
        slug: &str,
        query: &FilterQuery,
    ) -> Result<MovieListResponse, AppError> {
        let prefix = match filter_type {
            "genre" => "v1/api/the-loai",
            "country" => "v1/api/quoc-gia",
            "list" => "v1/api/danh-sach",
            "year" => "v1/api/nam",
            other => return Err(AppError::Api(format!("unknown filter type: {other}"))),
        };
        let url = build_url(
            &format!("{}/{}/{}", self.base_url, prefix, encode_path_segment(slug)),
            query,
        )?;
        let val = self.get_json_cached(&url).await?;
        parse_movie_list_value(&val)
    }

    pub async fn search_movies(&self, keyword: &str, query: &FilterQuery) -> Result<MovieListResponse, AppError> {
        let mut parsed = url::Url::parse(&build_url(&format!("{}/v1/api/tim-kiem", self.base_url), query)?)
            .map_err(|e| AppError::Parse(e.to_string()))?;
        parsed.query_pairs_mut().append_pair("keyword", keyword);
        let val = self.get_json_cached(parsed.as_str()).await?;
        parse_movie_list_value(&val)
    }

    pub async fn parse_hls_variants(&self, m3u8_url: &str) -> Result<Vec<HlsVariant>, AppError> {
        let text = self
            .http
            .get(m3u8_url)
            .send()
            .await
            .map_err(AppError::Http)?
            .error_for_status()
            .map_err(AppError::Http)?
            .text()
            .await
            .map_err(AppError::Http)?;
        Ok(parse_hls_manifest(&text, m3u8_url))
    }
}

fn encode_path_segment(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn build_url(base: &str, query: &FilterQuery) -> Result<String, AppError> {
    let mut params: Vec<(String, String)> = vec![
        ("page".into(), query.page.unwrap_or(1).to_string()),
        ("limit".into(), query.limit.unwrap_or(24).to_string()),
    ];
    for (key, val) in [
        ("sort_field", &query.sort_field),
        ("sort_type", &query.sort_type),
        ("sort_lang", &query.sort_lang),
        ("country", &query.country),
        ("category", &query.category),
        ("year", &query.year),
    ] {
        if let Some(v) = val {
            params.push((key.to_string(), v.clone()));
        }
    }
    url::Url::parse_with_params(base, &params)
        .map(|u| u.to_string())
        .map_err(|e| AppError::Parse(e.to_string()))
}

pub fn parse_hls_manifest(manifest: &str, base_url: &str) -> Vec<HlsVariant> {
    let base = url::Url::parse(base_url).ok();
    let mut lines = manifest.lines();
    let mut variants = Vec::new();
    while let Some(line) = lines.next() {
        let line = line.trim();
        if !line.starts_with("#EXT-X-STREAM-INF") {
            continue;
        }
        let height = attr(line, "RESOLUTION")
            .and_then(|r| r.split('x').nth(1).and_then(|h| h.parse::<u32>().ok()));
        let bandwidth = attr(line, "BANDWIDTH")
            .and_then(|b| b.parse::<u64>().ok())
            .unwrap_or(0);
        let uri = lines.by_ref().map(str::trim).find(|l| !l.is_empty() && !l.starts_with('#'));
        let Some(uri) = uri else { continue };
        let url = base.as_ref().and_then(|b| b.join(uri).ok()).map(|u| u.to_string()).unwrap_or_else(|| uri.to_string());
        let height = height.unwrap_or(0);
        let label = if height >= 2160 || bandwidth >= 5_000_000 {
            "4K"
        } else if height >= 1080 || bandwidth >= 3_000_000 {
            "1080p"
        } else if height >= 720 || bandwidth >= 1_500_000 {
            "720p"
        } else if height >= 480 || bandwidth >= 800_000 {
            "480p"
        } else {
            "360p"
        };
        variants.push(HlsVariant {
            label: label.to_string(),
            url,
            resolution: attr(line, "RESOLUTION").map(str::to_string),
            height,
            bandwidth,
        });
    }
    variants.sort_by(|a, b| b.height.cmp(&a.height).then(b.bandwidth.cmp(&a.bandwidth)));
    variants
}

fn attr<'a>(line: &'a str, key: &str) -> Option<&'a str> {
    line.split(", ")
        .find_map(|p| p.strip_prefix(&format!("{key}=")))
        .or_else(|| line.split(',').find_map(|p| p.trim().strip_prefix(&format!("{key}="))))
}

fn strip_html(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut in_tag = false;
    for c in s.chars() {
        match c {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    out.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
}

pub fn parse_movie_list_value(val: &Value) -> Result<MovieListResponse, AppError> {
    let data = val.get("data");
    let domain = val
        .get("APP_DOMAIN_CDN_IMAGE")
        .or_else(|| data.and_then(|d| d.get("APP_DOMAIN_CDN_IMAGE")))
        .and_then(Value::as_str);
    let (items, pagination, title_page) = if let Some(items) = val.get("items") {
        (
            items.clone(),
            val.get("pagination").cloned(),
            val.get("titlePage")
                .or_else(|| val.get("title_page"))
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string(),
        )
    } else {
        let data = data.ok_or_else(|| AppError::Parse("missing data".into()))?;
        (
            data.get("items").cloned().unwrap_or(Value::Array(vec![])),
            data.pointer("/params/pagination").cloned(),
            data.get("titlePage")
                .or_else(|| data.get("title_page"))
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string(),
        )
    };
    let items: Vec<MovieSummary> = items
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|it| parse_summary(it, domain))
                .collect()
        })
        .unwrap_or_default();
    let pagination = pagination
        .as_ref()
        .map(parse_pagination)
        .unwrap_or(Pagination { total_items: 0, total_items_per_page: 0, current_page: 0, total_pages: 0 });
    Ok(MovieListResponse { title_page, items, pagination })
}

/// Resilient `Pagination` parser: accepts camelCase (`totalItems`, ...) and
/// snake_case (`total_items`, ...) keys, defaulting missing fields to 0.
fn parse_pagination(p: &Value) -> Pagination {
    let field = |keys: &[&str]| keys.iter().find_map(|k| p.get(*k)).and_then(Value::as_u64);
    Pagination {
        total_items: field(&["totalItems", "total_items"]).unwrap_or(0),
        total_items_per_page: field(&["totalItemsPerPage", "total_items_per_page"]).unwrap_or(0) as u32,
        current_page: field(&["currentPage", "current_page"]).unwrap_or(0) as u32,
        total_pages: field(&["totalPages", "total_pages"]).unwrap_or(0) as u32,
    }
}

fn parse_imdb_rating(movie: &Value) -> Option<f64> {
    ["/imdb/rating", "/imdb/vote_average", "/imdb_rating", "/imdbRating"]
        .iter()
        .filter_map(|path| movie.pointer(path))
        .find_map(|value| value.as_f64().or_else(|| value.as_str()?.parse().ok()))
        .filter(|&rating| rating.is_finite() && rating > 0.0 && rating <= 10.0)
}

fn parse_summary(it: &Value, domain: Option<&str>) -> Option<MovieSummary> {
    let rating = it.pointer("/tmdb/vote_average").and_then(Value::as_f64);
    Some(MovieSummary {
        id: it.get("_id")?.as_str()?.to_string(),
        name: it.get("name")?.as_str()?.to_string(),
        slug: it.get("slug")?.as_str()?.to_string(),
        origin_name: it.get("origin_name").and_then(Value::as_str).unwrap_or("").to_string(),
        poster_url: normalize_image_url(it.get("poster_url").and_then(Value::as_str).unwrap_or(""), domain),
        thumb_url: normalize_image_url(it.get("thumb_url").and_then(Value::as_str).unwrap_or(""), domain),
        year: it.get("year").and_then(Value::as_i64).map(|y| y as i32),
        quality: it.get("quality").and_then(Value::as_str).unwrap_or("").to_string(),
        lang: it.get("lang").and_then(Value::as_str).unwrap_or("").to_string(),
        episode_current: it.get("episode_current").and_then(Value::as_str).unwrap_or("").to_string(),
        time: it.get("time").and_then(Value::as_str).unwrap_or("").to_string(),
        movie_type: it.get("type").and_then(Value::as_str).unwrap_or("").to_string(),
        tmdb_rating: rating,
        imdb_rating: parse_imdb_rating(it),
        category: taxonomy(it.get("category"), domain),
        country: taxonomy(it.get("country"), domain),
    })
}

fn parse_taxonomy_list_value(val: &Value) -> Vec<TaxonomyItem> {
    let arr = val
        .as_array()
        .or_else(|| val.get("items").and_then(Value::as_array))
        .or_else(|| val.pointer("/data/items").and_then(Value::as_array));
    let Some(arr) = arr else {
        return Vec::new();
    };
    arr.iter()
        .filter_map(|t| {
            let name = t.get("name").and_then(Value::as_str)?.trim();
            let slug = t.get("slug").and_then(Value::as_str)?.trim();
            if name.is_empty() || slug.is_empty() {
                return None;
            }
            let id = t
                .get("_id")
                .or_else(|| t.get("id"))
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            Some(TaxonomyItem {
                id,
                name: name.to_string(),
                slug: slug.to_string(),
            })
        })
        .collect()
}

fn taxonomy(v: Option<&Value>, _domain: Option<&str>) -> Vec<TaxonomyItem> {
    v.map(parse_taxonomy_list_value).unwrap_or_default()
}

pub fn parse_movie_detail_value(val: &Value) -> Result<MovieDetail, AppError> {
    let domain = val.get("APP_DOMAIN_CDN_IMAGE").and_then(Value::as_str);
    let m = val.get("movie").ok_or_else(|| AppError::Parse("missing movie".into()))?;
    let episodes: Vec<EpisodeServer> = val
        .get("episodes")
        .and_then(Value::as_array)
        .map(|servers| {
            servers
                .iter()
                .filter_map(|s| {
                    Some(EpisodeServer {
                        server_name: s.get("server_name")?.as_str()?.to_string(),
                        server_data: s
                            .get("server_data")
                            .and_then(Value::as_array)?
                            .iter()
                            .filter_map(|e| {
                                let name = e.get("name").and_then(Value::as_str)?.to_string();
                                Some(EpisodeItem {
                                    name,
                                    slug: e.get("slug").and_then(Value::as_str).unwrap_or("").to_string(),
                                    filename: e.get("filename").or_else(|| e.get("file")).and_then(Value::as_str).unwrap_or("").to_string(),
                                    link_embed: e.get("link_embed").and_then(Value::as_str).unwrap_or("").to_string(),
                                    link_m3u8: e.get("link_m3u8").and_then(Value::as_str).unwrap_or("").to_string(),
                                })
                            })
                            .collect(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    let strings = |key: &str| {
        m.get(key)
            .and_then(Value::as_array)
            .map(|arr| arr.iter().filter_map(Value::as_str).map(str::to_string).collect())
            .unwrap_or_default()
    };
    Ok(MovieDetail {
        id: m.get("_id").and_then(Value::as_str).unwrap_or("").to_string(),
        name: m.get("name").and_then(Value::as_str).unwrap_or("").to_string(),
        slug: m.get("slug").and_then(Value::as_str).unwrap_or("").to_string(),
        origin_name: m.get("origin_name").and_then(Value::as_str).unwrap_or("").to_string(),
        content: strip_html(m.get("content").and_then(Value::as_str).unwrap_or("")),
        movie_type: m.get("type").and_then(Value::as_str).unwrap_or("").to_string(),
        status: m.get("status").and_then(Value::as_str).unwrap_or("").to_string(),
        poster_url: normalize_image_url(m.get("poster_url").and_then(Value::as_str).unwrap_or(""), domain),
        thumb_url: normalize_image_url(m.get("thumb_url").and_then(Value::as_str).unwrap_or(""), domain),
        trailer_url: m.get("trailer_url").and_then(Value::as_str).unwrap_or("").to_string(),
        time: m.get("time").and_then(Value::as_str).unwrap_or("").to_string(),
        episode_current: m.get("episode_current").and_then(Value::as_str).unwrap_or("").to_string(),
        episode_total: m.get("episode_total").and_then(Value::as_str).unwrap_or("").to_string(),
        quality: m.get("quality").and_then(Value::as_str).unwrap_or("").to_string(),
        lang: m.get("lang").and_then(Value::as_str).unwrap_or("").to_string(),
        year: m.get("year").and_then(Value::as_i64).map(|y| y as i32),
        view: m.get("view").and_then(Value::as_u64).unwrap_or(0),
        actor: strings("actor"),
        director: strings("director"),
        category: taxonomy(m.get("category"), domain),
        country: taxonomy(m.get("country"), domain),
        tmdb_rating: m.pointer("/tmdb/vote_average").and_then(Value::as_f64),
        imdb_rating: parse_imdb_rating(m),
        imdb_id: m.get("imdb_id").and_then(Value::as_str).map(str::to_string),
        episodes,
    })
}

#[cfg(test)]
mod tests {
    #[test]
    fn imdb_rating_is_not_inferred_from_other_ratings_or_ids() {
        assert_eq!(super::parse_imdb_rating(&serde_json::json!({"imdb": {"rating": "5.7"}})), Some(5.7));
        assert_eq!(super::parse_imdb_rating(&serde_json::json!({"imdb_rating": 8.0})), Some(8.0));
        assert_eq!(super::parse_imdb_rating(&serde_json::json!({"imdb_id": "tt0123456", "tmdb": {"vote_average": 6.5}})), None);
        assert_eq!(super::parse_imdb_rating(&serde_json::json!({"imdb": {"rating": 22}})), None);
    }

    use super::*;

    #[test]
    fn parses_v3_list() {
        let val = serde_json::json!({
            "title_page": "Phim mới",
            "APP_DOMAIN_CDN_IMAGE": "https://cdn.example.com",
            "items": [{"_id": "1", "name": "A", "slug": "a", "poster_url": "/p.jpg",
                        "tmdb": {"vote_average": 8.5}}],
            "pagination": {"total_items": 1, "total_items_per_page": 24,
                            "current_page": 1, "total_pages": 1}
        });
        let res = parse_movie_list_value(&val).unwrap();
        assert_eq!(res.items.len(), 1);
        assert_eq!(res.items[0].tmdb_rating, Some(8.5));
        assert_eq!(res.pagination.total_pages, 1);
    }

    #[test]
    fn parses_v1_list() {
        let val = serde_json::json!({
            "data": {
                "items": [{"_id": "2", "name": "B", "slug": "b"}],
                "params": {"pagination": {"total_items": 5, "total_items_per_page": 24,
                                           "current_page": 1, "total_pages": 1}}
            }
        });
        let res = parse_movie_list_value(&val).unwrap();
        assert_eq!(res.items[0].id, "2");
        assert_eq!(res.pagination.total_items, 5);
    }

    #[test]
    fn parses_movie_detail() {
        let val = serde_json::json!({
            "movie": {"_id": "1", "name": "A", "slug": "a",
                       "content": "<p>Hello&nbsp;world &amp; more</p>",
                       "actor": ["X"], "tmdb": {"vote_average": 7.0}},
            "episodes": [{"server_name": "srv", "server_data": [
                {"name": "Tap 1", "slug": "t1", "filename": "f", "link_embed": "", "link_m3u8": ""}]}]
        });
        let d = parse_movie_detail_value(&val).unwrap();
        assert_eq!(d.content, "Hello world & more");
        assert_eq!(d.episodes[0].server_data.len(), 1);
        assert_eq!(d.tmdb_rating, Some(7.0));
    }

    #[test]
    fn parses_taxonomy_list_with_underscore_and_plain_id() {
        let val = serde_json::json!([
            {"_id": "1", "name": "Hành Động", "slug": "hanh-dong"},
            {"id": "2", "name": "Âu Mỹ", "slug": "au-my"}
        ]);
        let list = parse_taxonomy_list_value(&val);
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].id, "1");
        assert_eq!(list[1].slug, "au-my");
    }

    #[test]
    fn parses_movie_detail_without_filename() {
        let val = serde_json::json!({
            "movie": {"_id": "1", "name": "A", "slug": "a", "category": [{"id": "c1", "name": "Hành Động", "slug": "hanh-dong"}]},
            "episodes": [{"server_name": "Vietsub", "server_data": [
                {"name": "Full", "slug": "full", "link_embed": "https://e", "link_m3u8": "https://m"}]}]
        });
        let d = parse_movie_detail_value(&val).unwrap();
        assert_eq!(d.category.len(), 1);
        assert_eq!(d.episodes[0].server_data.len(), 1);
        assert_eq!(d.episodes[0].server_data[0].filename, "");
    }

    #[test]
    fn parses_hls_manifest() {
        let manifest = "#EXTM3U\n#EXT-X-STREAM-INF:RESOLUTION=1920x1080,BANDWIDTH=3000000\nabs.m3u8\n#EXT-X-STREAM-INF:RESOLUTION=640x360,BANDWIDTH=500000\nrel.m3u8\n";
        let v = parse_hls_manifest(manifest, "https://cdn.example.com/hls/");
        assert_eq!(v.len(), 2);
        assert_eq!(v[0].label, "1080p");
        assert_eq!(v[0].url, "https://cdn.example.com/hls/abs.m3u8");
        assert_eq!(v[1].label, "360p");
        assert_eq!(v[1].url, "https://cdn.example.com/hls/rel.m3u8");
    }
}