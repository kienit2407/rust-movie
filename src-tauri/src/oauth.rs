use serde::Serialize;
use tauri::Emitter;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpListener;
use tokio::time::{timeout, Duration};

use crate::error::AppError;

pub const OAUTH_CALLBACK_PORT: u16 = 43821;
pub const OAUTH_REDIRECT_URL: &str = "http://127.0.0.1:43821/auth/callback";

const LISTENER_TIMEOUT: Duration = Duration::from_secs(180);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OAuthCallbackPayload {
    pub code: Option<String>,
    pub access_token: Option<String>,
    pub refresh_token: Option<String>,
    pub error: Option<String>,
    pub error_description: Option<String>,
}

/// Pure helper: parse an HTTP request target like `/auth/callback?code=...&error=...`
/// into an `OAuthCallbackPayload`.
pub fn parse_callback_query(request_target: &str) -> OAuthCallbackPayload {
    let url = match url::Url::parse(&format!("http://localhost{request_target}")) {
        Ok(u) => u,
        Err(_) => {
            return OAuthCallbackPayload {
                code: None,
                access_token: None,
                refresh_token: None,
                error: None,
                error_description: None,
            }
        }
    };

    let mut code = None;
    let mut access_token = None;
    let mut refresh_token = None;
    let mut error = None;
    let mut error_description = None;

    for (key, value) in url.query_pairs() {
        match key.as_ref() {
            "code" => code = Some(value.into_owned()),
            "access_token" => access_token = Some(value.into_owned()),
            "refresh_token" => refresh_token = Some(value.into_owned()),
            "error" => error = Some(value.into_owned()),
            "error_description" => error_description = Some(value.into_owned()),
            _ => {}
        }
    }

    OAuthCallbackPayload {
        code,
        access_token,
        refresh_token,
        error,
        error_description,
    }
}

fn has_credential(payload: &OAuthCallbackPayload) -> bool {
    payload.code.is_some() || payload.access_token.is_some() || payload.error.is_some()
}

fn callback_received_page() -> &'static str {
    "<!DOCTYPE html>
<html lang=\"vi\">
<head>
<meta charset=\"utf-8\" />
<title>Rust Movie</title>
</head>
<body style=\"margin:0;background:#0b0c10;color:#e85d3a;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;\">
<div style=\"text-align:center;\">
<h1 style=\"font-size:2rem;margin-bottom:0.5rem;\">Rust Movie đã nhận phản hồi</h1>
<p style=\"color:#e8e8ee;\">Quay lại Rust Movie để kiểm tra trạng thái đăng nhập.</p>
</div>
</body>
</html>"
}

/// Page used when the provider redirects with a fragment (e.g. `#access_token=...`).
/// It forwards the hash into the query string and waits for the next request.
fn fragment_forward_page() -> &'static str {
    "<!DOCTYPE html>
<html>
<head><meta charset=\"utf-8\" /><title>Rust Movie</title></head>
<body>
<script>
(function () {
  var hash = window.location.hash.replace(/^#/, '');
  if (hash && hash.length > 0) {
    window.location.replace('/auth/callback?' + hash);
  }
})();
</script>
</body>
</html>"
}

async fn write_response(stream: &mut tokio::net::tcp::OwnedWriteHalf, body: &str) {
    let resp = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        body.len(),
        body
    );
    // Ignore write errors: the browser may have already disconnected.
    let _ = stream.write_all(resp.as_bytes()).await;
    let _ = stream.shutdown().await;
}

/// Listen for a single OAuth callback on `OAUTH_CALLBACK_PORT`.
///
/// Returns the redirect URL immediately if the port is already bound (so repeated
/// clicks don't crash). Otherwise spawns a background task with a 180s timeout that
/// waits for the callback, emits the `oauth-callback` Tauri event, and exits.
pub async fn listen_oauth_callback(app: tauri::AppHandle) -> Result<String, AppError> {
    let listener = match TcpListener::bind(("127.0.0.1", OAUTH_CALLBACK_PORT)).await {
        Ok(l) => l,
        Err(_) => return Ok(OAUTH_REDIRECT_URL.to_string()),
    };

    tokio::spawn(async move {
        let _ = timeout(LISTENER_TIMEOUT, async {
            loop {
                let Ok((stream, _)) = listener.accept().await else {
                    break;
                };

                let (read_half, mut write_half) = stream.into_split();
                let mut reader = BufReader::new(read_half);
                let mut request_line = String::new();
                if reader.read_line(&mut request_line).await.unwrap_or(0) == 0 {
                    continue;
                }

                // Request line looks like: GET /auth/callback?code=... HTTP/1.1
                let request_target = request_line
                    .split_whitespace()
                    .nth(1)
                    .unwrap_or("/")
                    .to_string();

                let payload = parse_callback_query(&request_target);

                if has_credential(&payload) {
                    let _ = write_response(&mut write_half, callback_received_page()).await;
                    let _ = app.emit("oauth-callback", payload);
                    break;
                } else {
                    // Fragment-based flow: ask the browser to forward the hash.
                    let _ = write_response(&mut write_half, fragment_forward_page()).await;
                }
            }
        })
        .await;
    });

    Ok(OAUTH_REDIRECT_URL.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_callback_query_success() {
        let payload = parse_callback_query("/auth/callback?code=abc123&refresh_token=r456");
        assert_eq!(payload.code.as_deref(), Some("abc123"));
        assert_eq!(payload.refresh_token.as_deref(), Some("r456"));
        assert!(payload.access_token.is_none());
        assert!(payload.error.is_none());
        assert!(has_credential(&payload));
    }

    #[test]
    fn parse_callback_query_error() {
        let payload =
            parse_callback_query("/auth/callback?error=access_denied&error_description=User%20denied");
        assert!(payload.code.is_none());
        assert_eq!(payload.error.as_deref(), Some("access_denied"));
        assert_eq!(
            payload.error_description.as_deref(),
            Some("User denied")
        );
        assert!(has_credential(&payload));
    }
}