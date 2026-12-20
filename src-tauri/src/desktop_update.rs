use serde::Serialize;
use std::{sync::Mutex, time::Duration};
use tauri::{ipc::Channel, AppHandle, State};
use tauri_plugin_updater::{Update, UpdaterExt};

const UPDATE_URL: &str =
    "https://github.com/kienit2407/rust-movie/releases/latest/download/latest.json";

#[derive(Default)]
enum Stage {
    #[default]
    Idle,
    Checking,
    Available(Update),
    Downloading,
    Ready(Update, Vec<u8>),
    Installing,
}

#[derive(Default)]
pub struct DesktopUpdateState(Mutex<Stage>);

#[derive(Serialize)]
pub struct UpdateInfo {
    version: String,
    notes: Option<String>,
    ready: bool,
}

fn update_info(update: &Update, ready: bool) -> UpdateInfo {
    UpdateInfo {
        version: update.version.clone(),
        notes: update.body.clone(),
        ready,
    }
}

#[tauri::command]
pub async fn desktop_update_check(
    app: AppHandle,
    state: State<'_, DesktopUpdateState>,
) -> Result<Option<UpdateInfo>, String> {
    let Some(key) = option_env!("RUSTMOVIE_UPDATER_PUBKEY").filter(|key| !key.trim().is_empty())
    else {
        return Ok(None); // Unsigned development and legacy packaging builds do not offer updates.
    };

    {
        let mut stage = state.0.lock().map_err(|_| "update_state")?;
        match &*stage {
            Stage::Available(update) => return Ok(Some(update_info(update, false))),
            Stage::Ready(update, _) => return Ok(Some(update_info(update, true))),
            Stage::Idle => *stage = Stage::Checking,
            _ => return Ok(None),
        }
    }

    let checked = async {
        let endpoint = UPDATE_URL.parse().map_err(|_| "update_endpoint")?;
        let updater = app
            .updater_builder()
            .pubkey(key)
            .endpoints(vec![endpoint])
            .and_then(|builder| builder.timeout(Duration::from_secs(15)).build())
            .map_err(|_| "update_config")?;
        updater.check().await.map_err(|error| {
            tracing::debug!("desktop update check unavailable: {error}");
            "update_check"
        })
    }
    .await;

    let mut stage = state.0.lock().map_err(|_| "update_state")?;
    match checked {
        Ok(Some(update)) => {
            let info = update_info(&update, false);
            *stage = Stage::Available(update);
            Ok(Some(info))
        }
        result => {
            *stage = Stage::Idle;
            result.map(|_| None).map_err(str::to_owned)
        }
    }
}

#[tauri::command]
pub async fn desktop_update_download(
    version: String,
    progress: Channel<u8>,
    state: State<'_, DesktopUpdateState>,
) -> Result<(), String> {
    let update = {
        let mut stage = state.0.lock().map_err(|_| "update_state")?;
        match std::mem::replace(&mut *stage, Stage::Downloading) {
            Stage::Available(update) if update.version == version => update,
            Stage::Ready(update, data) if update.version == version => {
                *stage = Stage::Ready(update, data);
                return Ok(());
            }
            other => {
                *stage = other;
                return Err("update_unavailable".into());
            }
        }
    };
    let mut loaded = 0_u64;
    let mut previous = 0;
    let downloaded = update
        .download(
            |size, total| {
                loaded = loaded.saturating_add(size as u64);
                let percent = total
                    .filter(|&total| total > 0)
                    .map(|total| (loaded.saturating_mul(100) / total).min(99) as u8);
                if let Some(percent) = percent.filter(|&percent| percent > previous) {
                    previous = percent;
                    let _ = progress.send(percent);
                }
            },
            || {},
        )
        .await;
    let mut stage = state.0.lock().map_err(|_| "update_state")?;
    match downloaded {
        Ok(bytes) => {
            *stage = Stage::Ready(update, bytes);
            let _ = progress.send(100);
            Ok(())
        }
        Err(error) => {
            tracing::warn!("desktop update download failed: {error}");
            *stage = Stage::Available(update);
            Err("update_download".into())
        }
    }
}

#[tauri::command]
pub async fn desktop_update_install(
    app: AppHandle,
    version: String,
    state: State<'_, DesktopUpdateState>,
) -> Result<(), String> {
    let (update, bytes) = {
        let mut stage = state.0.lock().map_err(|_| "update_state")?;
        match std::mem::replace(&mut *stage, Stage::Installing) {
            Stage::Ready(update, bytes) if update.version == version => (update, bytes),
            other => {
                *stage = other;
                return Err("update_not_ready".into());
            }
        }
    };
    match update.install(&bytes) {
        Ok(()) => app.restart(),
        Err(error) => {
            tracing::warn!("desktop update install failed: {error}");
            *state.0.lock().map_err(|_| "update_state")? = Stage::Ready(update, bytes);
            Err("update_install".into())
        }
    }
}
