# NSIS installer hooks for Liquid Phim (Tauri v2)
# Referenced by bundle.windows.nsis.installerHooks.
# See https://tauri.app/reference/config/#nsisconfig for hook semantics.

!macro NSIS_HOOK_POSTINSTALL
  # Runs after the app is installed.
  # Customization ready: e.g. create shortcuts, register protocols, write config.
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  # Runs after the app is uninstalled.
  # Customization ready: e.g. remove leftover cache/config directories.
!macroend