mod desktop_update;
mod error;
mod kkphim;
mod models;
mod oauth;
mod storage;

use error::AppError;
use kkphim::KkPhimClient;
use models::{
    AppSettings, FilterQuery, HlsVariant, LocalFavorite, LocalSearchHistoryItem, LocalWatchHistory,
    MovieDetail, MovieListResponse, PlatformInfo, StorageStats, TaxonomyItem,
};
use storage::LocalStore;
use tauri::Manager;

pub struct AppState {
    pub api: KkPhimClient,
    pub store: LocalStore,
}

// ---------------------------------------------------------------------------
// API commands
// ---------------------------------------------------------------------------

#[tauri::command]
async fn get_latest_movies(
    state: tauri::State<'_, AppState>,
    page: Option<u32>,
    limit: Option<u32>,
) -> Result<MovieListResponse, AppError> {
    state
        .api
        .get_latest_movies(page.unwrap_or(1), limit.unwrap_or(24))
        .await
}

#[tauri::command]
async fn get_movie_detail(
    state: tauri::State<'_, AppState>,
    slug: String,
) -> Result<MovieDetail, AppError> {
    state.api.get_movie_detail(&slug).await
}

#[tauri::command]
async fn get_genres(state: tauri::State<'_, AppState>) -> Result<Vec<TaxonomyItem>, AppError> {
    state.api.get_genres().await
}

#[tauri::command]
async fn get_countries(state: tauri::State<'_, AppState>) -> Result<Vec<TaxonomyItem>, AppError> {
    state.api.get_countries().await
}

#[tauri::command]
async fn get_movies_by_filter(
    state: tauri::State<'_, AppState>,
    filter_type: String,
    slug: String,
    query: Option<FilterQuery>,
) -> Result<MovieListResponse, AppError> {
    state
        .api
        .get_movies_by_filter(&filter_type, &slug, &query.unwrap_or_default())
        .await
}

#[tauri::command]
async fn search_movies(
    state: tauri::State<'_, AppState>,
    keyword: String,
    query: Option<FilterQuery>,
) -> Result<MovieListResponse, AppError> {
    state
        .api
        .search_movies(&keyword, &query.unwrap_or_default())
        .await
}

#[tauri::command]
async fn parse_hls_variants(
    state: tauri::State<'_, AppState>,
    m3u8_url: String,
) -> Result<Vec<HlsVariant>, AppError> {
    state.api.parse_hls_variants(&m3u8_url).await
}

#[tauri::command]
async fn clear_api_cache(state: tauri::State<'_, AppState>) -> Result<usize, AppError> {
    Ok(state.api.clear_cache().await)
}

// ---------------------------------------------------------------------------
// Local storage commands
// ---------------------------------------------------------------------------

#[tauri::command]
fn list_favorites(state: tauri::State<'_, AppState>) -> Result<Vec<LocalFavorite>, AppError> {
    state.store.list_favorites()
}

#[tauri::command]
fn toggle_favorite(
    state: tauri::State<'_, AppState>,
    favorite: LocalFavorite,
) -> Result<bool, AppError> {
    state.store.toggle_favorite(favorite)
}

#[tauri::command]
fn remove_favorites(
    state: tauri::State<'_, AppState>,
    slugs: Vec<String>,
) -> Result<usize, AppError> {
    state.store.remove_favorites(&slugs)
}

#[tauri::command]
fn list_watch_history(
    state: tauri::State<'_, AppState>,
    limit: Option<usize>,
) -> Result<Vec<LocalWatchHistory>, AppError> {
    state.store.list_watch_history(limit.unwrap_or(100))
}

#[tauri::command]
fn upsert_watch_history(
    state: tauri::State<'_, AppState>,
    entry: LocalWatchHistory,
) -> Result<(), AppError> {
    state.store.upsert_watch_history(entry)
}

#[tauri::command]
fn remove_watch_history(state: tauri::State<'_, AppState>, slug: String) -> Result<(), AppError> {
    state.store.remove_watch_history(&slug)
}

#[tauri::command]
fn clear_watch_history(state: tauri::State<'_, AppState>) -> Result<(), AppError> {
    state.store.clear_watch_history()
}

#[tauri::command]
fn list_search_history(
    state: tauri::State<'_, AppState>,
    limit: Option<usize>,
) -> Result<Vec<LocalSearchHistoryItem>, AppError> {
    state.store.list_search_history(limit.unwrap_or(50))
}

#[tauri::command]
fn add_search_history(state: tauri::State<'_, AppState>, keyword: String) -> Result<(), AppError> {
    state.store.add_search_history(&keyword)
}

#[tauri::command]
fn remove_search_history(
    state: tauri::State<'_, AppState>,
    keyword: String,
) -> Result<(), AppError> {
    state.store.remove_search_history(&keyword)
}

#[tauri::command]
fn clear_search_history(state: tauri::State<'_, AppState>) -> Result<(), AppError> {
    state.store.clear_search_history()
}

#[tauri::command]
fn get_settings(state: tauri::State<'_, AppState>) -> Result<AppSettings, AppError> {
    state.store.get_settings()
}

#[tauri::command]
fn save_settings(state: tauri::State<'_, AppState>, settings: AppSettings) -> Result<(), AppError> {
    state.store.save_settings(&settings)
}

#[tauri::command]
async fn get_storage_stats(state: tauri::State<'_, AppState>) -> Result<StorageStats, AppError> {
    let memory_cache_entries = state.api.cache_len().await;
    state.store.get_storage_stats(memory_cache_entries)
}

// ---------------------------------------------------------------------------
// Misc commands
// ---------------------------------------------------------------------------

#[tauri::command]
async fn start_oauth_listener(app: tauri::AppHandle) -> Result<String, AppError> {
    oauth::listen_oauth_callback(app).await
}

#[tauri::command]
fn get_platform_info() -> PlatformInfo {
    PlatformInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
    }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info".to_string().into()),
        )
        .init();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(desktop_update::DesktopUpdateState::default())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let store = LocalStore::open(data_dir.join("rust_movie.db"))?;
            let api = KkPhimClient::new()?;
            app.manage(AppState { api, store });

            #[cfg(target_os = "windows")]
            {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.set_decorations(false);
                    let _ = win.set_shadow(true);
                }
            }

            #[cfg(target_os = "macos")]
            {
                use tauri::menu::{MenuBuilder, PredefinedMenuItem, SubmenuBuilder};

                let app_menu = SubmenuBuilder::new(app, "Rust Movie")
                    .item(&PredefinedMenuItem::about(app, Some("About Rust Movie"), None)?)
                    .separator()
                    .item(&PredefinedMenuItem::hide(app, None)?)
                    .item(&PredefinedMenuItem::hide_others(app, None)?)
                    .item(&PredefinedMenuItem::show_all(app, None)?)
                    .separator()
                    .item(&PredefinedMenuItem::quit(app, None)?)
                    .build()?;

                let edit_menu = SubmenuBuilder::new(app, "Edit")
                    .item(&PredefinedMenuItem::undo(app, None)?)
                    .item(&PredefinedMenuItem::redo(app, None)?)
                    .separator()
                    .item(&PredefinedMenuItem::cut(app, None)?)
                    .item(&PredefinedMenuItem::copy(app, None)?)
                    .item(&PredefinedMenuItem::paste(app, None)?)
                    .item(&PredefinedMenuItem::select_all(app, None)?)
                    .build()?;

                let window_menu = SubmenuBuilder::new(app, "Window")
                    .item(&PredefinedMenuItem::minimize(app, None)?)
                    .item(&PredefinedMenuItem::maximize(app, None)?)
                    .separator()
                    .item(&PredefinedMenuItem::close_window(app, None)?)
                    .build()?;

                let menu = MenuBuilder::new(app)
                    .item(&app_menu)
                    .item(&edit_menu)
                    .item(&window_menu)
                    .build()?;
                app.set_menu(menu)?;
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            desktop_update::desktop_update_check,
            desktop_update::desktop_update_download,
            desktop_update::desktop_update_install,
            get_latest_movies,
            get_movie_detail,
            get_genres,
            get_countries,
            get_movies_by_filter,
            search_movies,
            parse_hls_variants,
            clear_api_cache,
            list_favorites,
            toggle_favorite,
            remove_favorites,
            list_watch_history,
            upsert_watch_history,
            remove_watch_history,
            clear_watch_history,
            list_search_history,
            add_search_history,
            remove_search_history,
            clear_search_history,
            get_settings,
            save_settings,
            get_storage_stats,
            start_oauth_listener,
            get_platform_info,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}