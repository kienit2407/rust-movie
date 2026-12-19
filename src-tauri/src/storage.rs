use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use rusqlite::Connection;

use crate::error::AppError;
use crate::models::{
    AppSettings, LocalFavorite, LocalSearchHistoryItem, LocalWatchHistory, StorageStats,
};

const SETTINGS_KEY: &str = "app_settings";
const MAX_WATCH_HISTORY: i64 = 100;
const MAX_SEARCH_HISTORY: i64 = 30;

pub struct LocalStore {
    db_path: PathBuf,
    conn: Mutex<Connection>,
}

fn map_err(e: rusqlite::Error) -> AppError {
    AppError::Storage(e.to_string())
}

impl LocalStore {
    pub fn open(db_path: PathBuf) -> Result<Self, AppError> {
        if let Some(parent) = db_path.parent() {
            fs::create_dir_all(parent).map_err(AppError::Io)?;
        }

        let conn = Connection::open(&db_path).map_err(map_err)?;
        conn.pragma_update(None, "journal_mode", "WAL").map_err(map_err)?;

        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS favorites (
                slug TEXT PRIMARY KEY,
                name TEXT,
                origin_name TEXT,
                poster_url TEXT,
                thumb_url TEXT,
                episode_current TEXT,
                quality TEXT,
                lang TEXT,
                year INTEGER,
                rating REAL,
                added_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS watch_history (
                slug TEXT PRIMARY KEY,
                name TEXT,
                origin_name TEXT,
                poster_url TEXT,
                thumb_url TEXT,
                episode_current TEXT,
                quality TEXT,
                lang TEXT,
                year INTEGER,
                movie_type TEXT,
                position_ms INTEGER NOT NULL,
                duration_ms INTEGER NOT NULL,
                last_server_index INTEGER NOT NULL,
                last_episode_index INTEGER NOT NULL,
                last_episode_name TEXT,
                last_episode_link TEXT,
                last_server_name TEXT,
                watched_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS search_history (
                keyword TEXT PRIMARY KEY,
                searched_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            "#,
        )
        .map_err(map_err)?;

        Ok(Self {
            db_path,
            conn: Mutex::new(conn),
        })
    }

    pub fn list_favorites(&self) -> Result<Vec<LocalFavorite>, AppError> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT slug, name, origin_name, poster_url, thumb_url, episode_current,
                        quality, lang, year, rating, added_at
                 FROM favorites ORDER BY added_at DESC",
            )
            .map_err(map_err)?;

        let rows = stmt
            .query_map([], |row| {
                Ok(LocalFavorite {
                    slug: row.get(0)?,
                    name: row.get(1)?,
                    origin_name: row.get(2)?,
                    poster_url: row.get(3)?,
                    thumb_url: row.get(4)?,
                    episode_current: row.get(5)?,
                    quality: row.get(6)?,
                    lang: row.get(7)?,
                    year: row.get(8)?,
                    rating: row.get(9)?,
                    added_at: row.get(10)?,
                })
            })
            .map_err(map_err)?;

        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(map_err)?);
        }
        Ok(out)
    }

    pub fn toggle_favorite(&self, fav: LocalFavorite) -> Result<bool, AppError> {
        let conn = self.conn.lock().unwrap();

        let exists: i64 = conn
            .query_row("SELECT COUNT(*) FROM favorites WHERE slug = ?1", [&fav.slug], |row| {
                row.get(0)
            })
            .map_err(map_err)?;

        if exists > 0 {
            conn.execute("DELETE FROM favorites WHERE slug = ?1", [&fav.slug])
                .map_err(map_err)?;
            Ok(false)
        } else {
            conn.execute(
                "INSERT INTO favorites (slug, name, origin_name, poster_url, thumb_url,
                                            episode_current, quality, lang, year, rating, added_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                rusqlite::params![
                    fav.slug,
                    fav.name,
                    fav.origin_name,
                    fav.poster_url,
                    fav.thumb_url,
                    fav.episode_current,
                    fav.quality,
                    fav.lang,
                    fav.year,
                    fav.rating,
                    fav.added_at
                ],
            )
            .map_err(map_err)?;
            Ok(true)
        }
    }

    pub fn remove_favorites(&self, slugs: &[String]) -> Result<usize, AppError> {
        if slugs.is_empty() {
            return Ok(0);
        }
        let conn = self.conn.lock().unwrap();

        let placeholders = vec!["?"; slugs.len()].join(", ");
        let sql = format!("DELETE FROM favorites WHERE slug IN ({placeholders})");
        let params: Vec<&dyn rusqlite::ToSql> =
            slugs.iter().map(|s| s as &dyn rusqlite::ToSql).collect();
        let count = conn.execute(&sql, params.as_slice()).map_err(map_err)?;
        Ok(count)
    }

    pub fn list_watch_history(&self, limit: usize) -> Result<Vec<LocalWatchHistory>, AppError> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT slug, name, origin_name, poster_url, thumb_url, episode_current,
                        quality, lang, year, movie_type, position_ms, duration_ms,
                        last_server_index, last_episode_index, last_episode_name,
                        last_episode_link, last_server_name, watched_at
                 FROM watch_history ORDER BY watched_at DESC LIMIT ?1",
            )
            .map_err(map_err)?;

        let rows = stmt
            .query_map([limit as i64], |row| {
                Ok(LocalWatchHistory {
                    slug: row.get(0)?,
                    name: row.get(1)?,
                    origin_name: row.get(2)?,
                    poster_url: row.get(3)?,
                    thumb_url: row.get(4)?,
                    episode_current: row.get(5)?,
                    quality: row.get(6)?,
                    lang: row.get(7)?,
                    year: row.get(8)?,
                    movie_type: row.get(9)?,
                    position_ms: row.get(10)?,
                    duration_ms: row.get(11)?,
                    last_server_index: row.get(12)?,
                    last_episode_index: row.get(13)?,
                    last_episode_name: row.get(14)?,
                    last_episode_link: row.get(15)?,
                    last_server_name: row.get(16)?,
                    watched_at: row.get(17)?,
                })
            })
            .map_err(map_err)?;

        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(map_err)?);
        }
        Ok(out)
    }

    pub fn upsert_watch_history(&self, entry: LocalWatchHistory) -> Result<(), AppError> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO watch_history
                (slug, name, origin_name, poster_url, thumb_url, episode_current,
                 quality, lang, year, movie_type, position_ms, duration_ms,
                 last_server_index, last_episode_index, last_episode_name,
                 last_episode_link, last_server_name, watched_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
            rusqlite::params![
                entry.slug,
                entry.name,
                entry.origin_name,
                entry.poster_url,
                entry.thumb_url,
                entry.episode_current,
                entry.quality,
                entry.lang,
                entry.year,
                entry.movie_type,
                entry.position_ms,
                entry.duration_ms,
                entry.last_server_index,
                entry.last_episode_index,
                entry.last_episode_name,
                entry.last_episode_link,
                entry.last_server_name,
                entry.watched_at
            ],
        )
        .map_err(map_err)?;

        conn.execute(
            "DELETE FROM watch_history WHERE slug NOT IN (
                SELECT slug FROM watch_history ORDER BY watched_at DESC LIMIT ?1
             )",
            [MAX_WATCH_HISTORY],
        )
        .map_err(map_err)?;

        Ok(())
    }

    pub fn remove_watch_history(&self, slug: &str) -> Result<(), AppError> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM watch_history WHERE slug = ?1", [slug])
            .map_err(map_err)?;
        Ok(())
    }

    pub fn clear_watch_history(&self) -> Result<(), AppError> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM watch_history", []).map_err(map_err)?;
        Ok(())
    }

    pub fn list_search_history(&self, limit: usize) -> Result<Vec<LocalSearchHistoryItem>, AppError> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT keyword, searched_at FROM search_history
                 ORDER BY searched_at DESC, rowid DESC LIMIT ?1",
            )
            .map_err(map_err)?;

        let rows = stmt
            .query_map([limit as i64], |row| {
                Ok(LocalSearchHistoryItem {
                    keyword: row.get(0)?,
                    searched_at: row.get(1)?,
                })
            })
            .map_err(map_err)?;

        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(map_err)?);
        }
        Ok(out)
    }

    pub fn add_search_history(&self, keyword: &str) -> Result<(), AppError> {
        let keyword = keyword.trim();
        if keyword.is_empty() {
            return Ok(());
        }
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO search_history (keyword, searched_at) VALUES (?1, ?2)",
            rusqlite::params![keyword, chrono::Utc::now().timestamp_millis()],
        )
        .map_err(map_err)?;

        conn.execute(
            "DELETE FROM search_history WHERE keyword NOT IN (
                SELECT keyword FROM search_history ORDER BY searched_at DESC LIMIT ?1
             )",
            [MAX_SEARCH_HISTORY],
        )
        .map_err(map_err)?;

        Ok(())
    }

    pub fn remove_search_history(&self, keyword: &str) -> Result<(), AppError> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM search_history WHERE keyword = ?1", [keyword])
            .map_err(map_err)?;
        Ok(())
    }

    pub fn clear_search_history(&self) -> Result<(), AppError> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM search_history", []).map_err(map_err)?;
        Ok(())
    }

    pub fn get_settings(&self) -> Result<AppSettings, AppError> {
        let conn = self.conn.lock().unwrap();
        let value: Option<String> = conn
            .query_row(
                "SELECT value FROM settings WHERE key = ?1",
                [SETTINGS_KEY],
                |row| row.get(0),
            )
            .ok();

        match value {
            Some(v) => serde_json::from_str(&v).map_err(|e| AppError::Parse(e.to_string())),
            None => Ok(AppSettings::default()),
        }
    }

    pub fn save_settings(&self, settings: &AppSettings) -> Result<(), AppError> {
        let value = serde_json::to_string(settings).map_err(|e| AppError::Parse(e.to_string()))?;
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
            rusqlite::params![SETTINGS_KEY, value],
        )
        .map_err(map_err)?;
        Ok(())
    }

    pub fn get_storage_stats(&self, memory_cache_entries: usize) -> Result<StorageStats, AppError> {
        let db_size_bytes = fs::metadata(&self.db_path).map(|m| m.len()).unwrap_or(0);

        let conn = self.conn.lock().unwrap();
        let favorites_count: usize = conn
            .query_row("SELECT COUNT(*) FROM favorites", [], |row| row.get(0))
            .map_err(map_err)?;
        let history_count: usize = conn
            .query_row("SELECT COUNT(*) FROM watch_history", [], |row| row.get(0))
            .map_err(map_err)?;
        let search_history_count: usize = conn
            .query_row("SELECT COUNT(*) FROM search_history", [], |row| row.get(0))
            .map_err(map_err)?;

        Ok(StorageStats {
            db_size_bytes,
            memory_cache_entries,
            favorites_count,
            history_count,
            search_history_count,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_store() -> LocalStore {
        let dir = tempfile::tempdir().unwrap();
        LocalStore::open(dir.path().join("test.db")).unwrap()
    }

    fn fav(slug: &str, added_at: i64) -> LocalFavorite {
        LocalFavorite {
            slug: slug.to_string(),
            name: format!("Film {slug}"),
            origin_name: slug.to_string(),
            poster_url: String::new(),
            thumb_url: String::new(),
            episode_current: String::new(),
            quality: String::new(),
            lang: String::new(),
            year: Some(2024),
            rating: Some(8.5),
            added_at,
        }
    }

    fn history(slug: &str, watched_at: i64) -> LocalWatchHistory {
        LocalWatchHistory {
            slug: slug.to_string(),
            name: format!("Film {slug}"),
            origin_name: slug.to_string(),
            poster_url: String::new(),
            thumb_url: String::new(),
            episode_current: String::new(),
            quality: String::new(),
            lang: String::new(),
            year: Some(2024),
            movie_type: "movie".to_string(),
            position_ms: 1000,
            duration_ms: 5000,
            last_server_index: 0,
            last_episode_index: 0,
            last_episode_name: String::new(),
            last_episode_link: String::new(),
            last_server_name: String::new(),
            watched_at,
        }
    }

    #[test]
    fn favorites_toggle_list_remove() {
        let store = temp_store();

        assert!(store.toggle_favorite(fav("a", 100)).unwrap());
        assert!(store.toggle_favorite(fav("b", 200)).unwrap());
        // Toggle again -> removed
        assert!(!store.toggle_favorite(fav("a", 100)).unwrap());

        let list = store.list_favorites().unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].slug, "b");

        assert_eq!(store.remove_favorites(&["b".to_string()]).unwrap(), 1);
        assert!(store.list_favorites().unwrap().is_empty());
    }

    #[test]
    fn watch_history_upsert_list_clear() {
        let store = temp_store();

        store.upsert_watch_history(history("x", 100)).unwrap();
        store.upsert_watch_history(history("y", 200)).unwrap();
        // Update existing entry
        let mut e = history("x", 300);
        e.position_ms = 4200;
        store.upsert_watch_history(e).unwrap();

        let list = store.list_watch_history(10).unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].slug, "x"); // most recent first
        assert_eq!(list[0].position_ms, 4200);

        store.remove_watch_history("y").unwrap();
        assert_eq!(store.list_watch_history(10).unwrap().len(), 1);

        store.clear_watch_history().unwrap();
        assert!(store.list_watch_history(10).unwrap().is_empty());
    }

    #[test]
    fn search_history_add_list_clear() {
        let store = temp_store();

        store.add_search_history("  hello  ").unwrap();
        store.add_search_history("   ").unwrap(); // ignored
        store.add_search_history("world").unwrap();

        let list = store.list_search_history(10).unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].keyword, "world");
        assert_eq!(list[1].keyword, "hello");

        store.remove_search_history("hello").unwrap();
        assert_eq!(store.list_search_history(10).unwrap().len(), 1);

        store.clear_search_history().unwrap();
        assert!(store.list_search_history(10).unwrap().is_empty());
    }

    #[test]
    fn settings_roundtrip() {
        let store = temp_store();

        // Default fallback
        let s = store.get_settings().unwrap();
        assert_eq!(s, AppSettings::default());

        let s2 = AppSettings {
            playback_seek_seconds: 15,
            ..AppSettings::default()
        };
        store.save_settings(&s2).unwrap();
        let loaded = store.get_settings().unwrap();
        assert_eq!(loaded, s2);
    }
}