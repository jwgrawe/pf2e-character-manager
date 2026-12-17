//! Signed in-app updates (ADR 0009).
//!
//! The update endpoints are fixed HTTPS URLs compiled into the app, one per channel; the web view only names the
//! channel. Every download is checked against the Ed25519 public key in `tauri.conf.json` (`plugins.updater.pubkey`)
//! before anything is installed, and nothing is downloaded until the user asks for it.

use std::sync::Mutex;

use serde::Serialize;
use tauri::{ipc::Channel, AppHandle, State, Url};
use tauri_plugin_updater::{Update, UpdaterExt};

const RELEASES: &str = "https://github.com/jwgrawe/pf2e-character-manager/releases";

/// The update found by the last check, waiting for the user to install it.
#[derive(Default)]
pub struct PendingUpdate(Mutex<Option<Update>>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    version: String,
    current_version: String,
    notes: Option<String>,
    date: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(tag = "event", content = "data", rename_all = "camelCase")]
pub enum DownloadEvent {
    #[serde(rename_all = "camelCase")]
    Started { content_length: Option<u64> },
    #[serde(rename_all = "camelCase")]
    Progress { chunk_length: usize },
    Finished,
}

fn endpoint(channel: &str) -> Result<Url, String> {
    let url = match channel {
        // GitHub's "latest" release: the newest published release that is not a pre-release.
        "stable" => format!("{RELEASES}/latest/download/latest.json"),
        // The rolling pre-release CI publishes on every push to main.
        "nightly" => format!("{RELEASES}/download/nightly/latest.json"),
        other => return Err(format!("Unknown update channel “{other}”.")),
    };
    url.parse().map_err(|error| format!("Bad update URL {url}: {error}"))
}

fn message(error: impl std::fmt::Display) -> String {
    error.to_string()
}

/// Looks for a newer version on the channel. Downloads nothing.
#[tauri::command]
pub async fn check_for_update(
    app: AppHandle,
    pending: State<'_, PendingUpdate>,
    channel: String,
) -> Result<Option<UpdateInfo>, String> {
    let updater = app
        .updater_builder()
        .endpoints(vec![endpoint(&channel)?])
        .map_err(message)?
        .build()
        .map_err(message)?;
    let update = updater.check().await.map_err(message)?;
    let info = update.as_ref().map(|update| UpdateInfo {
        version: update.version.clone(),
        current_version: update.current_version.clone(),
        notes: update.body.clone(),
        date: update.date.map(|date| date.to_string()),
    });
    *pending.0.lock().map_err(message)? = update;
    Ok(info)
}

/// Downloads the update found by the last check, verifies its signature and installs it. On Windows the installer
/// closes the app; elsewhere the web view offers a restart afterwards.
#[tauri::command]
pub async fn install_update(pending: State<'_, PendingUpdate>, on_event: Channel<DownloadEvent>) -> Result<(), String> {
    let update = pending.0.lock().map_err(message)?.take();
    let Some(update) = update else {
        return Err("No update is waiting to be installed. Check for updates again.".into());
    };
    let mut started = false;
    update
        .download_and_install(
            |chunk_length, content_length| {
                if !started {
                    let _ = on_event.send(DownloadEvent::Started { content_length });
                    started = true;
                }
                let _ = on_event.send(DownloadEvent::Progress { chunk_length });
            },
            || {
                let _ = on_event.send(DownloadEvent::Finished);
            },
        )
        .await
        .map_err(message)
}

#[tauri::command]
pub fn restart_app(app: AppHandle) {
    app.restart();
}
