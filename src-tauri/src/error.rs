use serde::Serializer;
use thiserror::Error;

/// Central error type for the whole application.
///
/// Serializes to its human-readable message so Tauri commands can simply
/// return `Result<T, AppError>` and the frontend receives a plain string.
#[derive(Debug, Error)]
pub enum AppError {
    #[error("HTTP error: {0}")]
    Http(#[from] reqwest::Error),

    #[error("API error: {0}")]
    Api(String),

    #[error("Storage error: {0}")]
    Storage(String),

    #[error("Parse error: {0}")]
    Parse(String),

    #[error("OAuth error: {0}")]
    OAuth(String),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
}

impl serde::Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn http_variant_display() {
        let err = AppError::Api("boom".into());
        assert_eq!(err.to_string(), "API error: boom");
    }

    #[test]
    fn all_variants_have_distinct_messages() {
        let cases = vec![
            (AppError::Api("a".into()), "API error: a"),
            (AppError::Storage("s".into()), "Storage error: s"),
            (AppError::Parse("p".into()), "Parse error: p"),
            (AppError::OAuth("o".into()), "OAuth error: o"),
        ];
        for (err, expected) in cases {
            assert_eq!(err.to_string(), expected);
        }
    }

    #[test]
    fn io_error_converts_from_std() {
        let io = std::io::Error::new(std::io::ErrorKind::NotFound, "missing");
        let err: AppError = io.into();
        assert!(matches!(err, AppError::Io(_)));
        assert!(err.to_string().contains("missing"));
    }

    #[test]
    fn serializes_to_plain_string() {
        let err = AppError::Api("nope".into());
        let json = serde_json::to_string(&err).unwrap();
        assert_eq!(json, "\"API error: nope\"");
    }

    #[test]
    fn serializes_nested_in_result_payload() {
        #[derive(serde::Serialize)]
        struct Cmd {
            err: AppError,
        }
        let json = serde_json::to_string(&Cmd {
            err: AppError::Parse("bad json".into()),
        })
        .unwrap();
        assert_eq!(json, r#"{"err":"Parse error: bad json"}"#);
    }
}