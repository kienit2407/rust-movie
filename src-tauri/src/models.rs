use serde::{Deserialize, Serialize};

/// Default image CDN used when no explicit domain is provided.
const DEFAULT_IMAGE_DOMAIN: &str = "https://phimimg.com";

/// Normalizes an image URL coming from the API.
///
/// - Trims whitespace; empty input yields `""`.
/// - Absolute `http://` / `https://` URLs are returned as-is.
/// - Protocol-relative `//...` URLs get `https:` prepended.
/// - Otherwise the (trimmed, trailing-`/`-stripped) domain is prepended with a
///   single `/`, falling back to the default CDN.
pub fn normalize_image_url(raw: &str, domain: Option<&str>) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        return trimmed.to_string();
    }
    if let Some(rest) = trimmed.strip_prefix("//") {
        return format!("https://{rest}");
    }
    let base = domain
        .map(str::trim)
        .filter(|d| !d.is_empty())
        .unwrap_or(DEFAULT_IMAGE_DOMAIN);
    let base = base.trim_end_matches('/');
    format!("{base}/{}", trimmed.trim_start_matches('/'))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaxonomyItem {
    #[serde(alias = "_id", default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub slug: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MovieSummary {
    pub id: String,
    pub name: String,
    pub slug: String,
    pub origin_name: String,
    pub poster_url: String,
    pub thumb_url: String,
    pub year: Option<i32>,
    pub quality: String,
    pub lang: String,
    pub episode_current: String,
    pub time: String,
    pub movie_type: String,
    pub tmdb_rating: Option<f64>,
    pub imdb_rating: Option<f64>,
    pub category: Vec<TaxonomyItem>,
    pub country: Vec<TaxonomyItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pagination {
    pub total_items: u64,
    pub total_items_per_page: u32,
    pub current_page: u32,
    pub total_pages: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MovieListResponse {
    pub title_page: String,
    pub items: Vec<MovieSummary>,
    pub pagination: Pagination,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpisodeItem {
    pub name: String,
    pub slug: String,
    pub filename: String,
    pub link_embed: String,
    pub link_m3u8: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpisodeServer {
    pub server_name: String,
    pub server_data: Vec<EpisodeItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MovieDetail {
    pub id: String,
    pub name: String,
    pub slug: String,
    pub origin_name: String,
    pub content: String,
    pub movie_type: String,
    pub status: String,
    pub poster_url: String,
    pub thumb_url: String,
    pub trailer_url: String,
    pub time: String,
    pub episode_current: String,
    pub episode_total: String,
    pub quality: String,
    pub lang: String,
    pub year: Option<i32>,
    pub view: u64,
    pub actor: Vec<String>,
    pub director: Vec<String>,
    pub category: Vec<TaxonomyItem>,
    pub country: Vec<TaxonomyItem>,
    pub tmdb_rating: Option<f64>,
    pub imdb_rating: Option<f64>,
    pub imdb_id: Option<String>,
    pub episodes: Vec<EpisodeServer>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterQuery {
    pub page: Option<u32>,
    pub limit: Option<u32>,
    pub sort_field: Option<String>,
    pub sort_type: Option<String>,
    pub sort_lang: Option<String>,
    pub country: Option<String>,
    pub category: Option<String>,
    pub year: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HlsVariant {
    pub label: String,
    pub url: String,
    pub resolution: Option<String>,
    pub height: u32,
    pub bandwidth: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalFavorite {
    pub slug: String,
    pub name: String,
    pub origin_name: String,
    pub poster_url: String,
    pub thumb_url: String,
    pub episode_current: String,
    pub quality: String,
    pub lang: String,
    pub year: Option<i32>,
    pub rating: Option<f64>,
    pub added_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalWatchHistory {
    pub slug: String,
    pub name: String,
    pub origin_name: String,
    pub poster_url: String,
    pub thumb_url: String,
    pub episode_current: String,
    pub quality: String,
    pub lang: String,
    pub year: Option<i32>,
    pub movie_type: String,
    pub position_ms: i64,
    pub duration_ms: i64,
    pub last_server_index: u32,
    pub last_episode_index: u32,
    pub last_episode_name: String,
    pub last_episode_link: String,
    pub last_server_name: String,
    pub watched_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalSearchHistoryItem {
    pub keyword: String,
    pub searched_at: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedAccount {
    pub id: String,
    pub email: String,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub last_used_at: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub language: String,
    pub auto_next_episode: bool,
    pub default_quality: String,
    pub playback_speed: f64,
    #[serde(
        default = "default_playback_seek_seconds",
        deserialize_with = "read_playback_seek_seconds"
    )]
    pub playback_seek_seconds: u8,
    pub volume: f64,
    pub saved_accounts: Vec<SavedAccount>,
}

fn default_playback_seek_seconds() -> u8 {
    10
}

fn read_playback_seek_seconds<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<u8, D::Error> {
    let value = serde_json::Value::deserialize(deserializer)?;
    Ok(match value.as_u64() {
        Some(5) => 5,
        Some(10) => 10,
        Some(15) => 15,
        _ => default_playback_seek_seconds(),
    })
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            language: "vi".to_string(),
            auto_next_episode: true,
            default_quality: "auto".to_string(),
            playback_speed: 1.0,
            playback_seek_seconds: default_playback_seek_seconds(),
            volume: 1.0,
            saved_accounts: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageStats {
    pub db_size_bytes: u64,
    pub memory_cache_entries: usize,
    pub favorites_count: usize,
    pub history_count: usize,
    pub search_history_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    pub os: String,
    pub arch: String,
    pub version: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_and_whitespace_return_empty() {
        assert_eq!(normalize_image_url("", None), "");
        assert_eq!(normalize_image_url("   ", Some("https://x.com")), "");
    }

    #[test]
    fn absolute_urls_pass_through() {
        assert_eq!(
            normalize_image_url("http://a.com/x.jpg", None),
            "http://a.com/x.jpg"
        );
        assert_eq!(
            normalize_image_url("  https://b.com/y.jpg  ", None),
            "https://b.com/y.jpg"
        );
    }

    #[test]
    fn protocol_relative_gets_https() {
        assert_eq!(
            normalize_image_url("//cdn.c.com/z.jpg", None),
            "https://cdn.c.com/z.jpg"
        );
    }

    #[test]
    fn relative_path_uses_given_domain() {
        assert_eq!(
            normalize_image_url("/posters/a.jpg", Some("https://phimimg.com/")),
            "https://phimimg.com/posters/a.jpg"
        );
        assert_eq!(
            normalize_image_url("posters/b.jpg", Some(" https://cdn.example.com// ")),
            "https://cdn.example.com/posters/b.jpg"
        );
    }

    #[test]
    fn relative_path_falls_back_to_default_domain() {
        assert_eq!(
            normalize_image_url("/posters/c.jpg", None),
            "https://phimimg.com/posters/c.jpg"
        );
        assert_eq!(
            normalize_image_url("d.jpg", Some("   ")),
            "https://phimimg.com/d.jpg"
        );
    }

    #[test]
    fn app_settings_defaults() {
        let s = AppSettings::default();
        assert_eq!(s.language, "vi");
        assert!(s.auto_next_episode);
        assert_eq!(s.default_quality, "auto");
        assert_eq!(s.playback_speed, 1.0);
        assert_eq!(s.playback_seek_seconds, 10);
        assert_eq!(s.volume, 1.0);
        assert!(s.saved_accounts.is_empty());
    }

    #[test]
    fn app_settings_seek_seconds_migrates_without_losing_other_preferences() {
        let settings = AppSettings {
            language: "en".into(),
            playback_speed: 1.5,
            ..AppSettings::default()
        };
        let mut persisted = serde_json::to_value(settings).unwrap();
        persisted.as_object_mut().unwrap().remove("playbackSeekSeconds");
        let legacy: AppSettings = serde_json::from_value(persisted.clone()).unwrap();
        assert_eq!(legacy.playback_seek_seconds, 10);
        assert_eq!(legacy.language, "en");
        assert_eq!(legacy.playback_speed, 1.5);
        for (value, expected) in [
            (serde_json::json!(5), 5),
            (serde_json::json!(15), 15),
            (serde_json::json!("15"), 10),
            (serde_json::json!(7), 10),
            (serde_json::Value::Null, 10),
        ] {
            persisted["playbackSeekSeconds"] = value;
            let restored: AppSettings = serde_json::from_value(persisted.clone()).unwrap();
            assert_eq!(restored.playback_seek_seconds, expected);
            assert_eq!(restored.language, "en");
        }
    }

    #[test]
    fn filter_query_default_is_all_none() {
        let q = FilterQuery::default();
        assert!(q.page.is_none() && q.limit.is_none() && q.year.is_none());
    }

    #[test]
    fn camel_case_serialization_roundtrip() {
        let item = TaxonomyItem {
            id: "1".into(),
            name: "Hành động".into(),
            slug: "hanh-dong".into(),
        };
        let json = serde_json::to_string(&item).unwrap();
        assert!(json.contains("\"name\""));
        let back: TaxonomyItem = serde_json::from_str(&json).unwrap();
        assert_eq!(back.slug, "hanh-dong");
    }

    #[test]
    fn taxonomy_item_accepts_underscore_id() {
        let raw = r#"{"_id":"abc123","name":"Âu Mỹ","slug":"au-my"}"#;
        let item: TaxonomyItem = serde_json::from_str(raw).unwrap();
        assert_eq!(item.id, "abc123");
        assert_eq!(item.name, "Âu Mỹ");
        assert_eq!(item.slug, "au-my");
    }
}