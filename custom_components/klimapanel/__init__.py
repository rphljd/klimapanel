"""KlimaPanel: room climate and air quality of the whole house, found from areas, floors and sensors."""

from __future__ import annotations

import copy
import hashlib
import os
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType

from .const import (
    CONF_ADMIN_ONLY,
    CONF_ICON,
    CONF_LANGUAGE,
    CONF_TITLE,
    DEFAULT_ICON,
    DEFAULT_TITLE,
    DOMAIN,
    PANEL_URL,
    SIGNAL_SETTINGS_UPDATED,
    STATIC_URL,
    STORAGE_KEY,
    STORAGE_VERSION,
    VERSION,
)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
FRONTEND_DIR = Path(__file__).parent / "frontend"
# KLIMAPANEL_DEV=1 serves the frontend without caching, for working on it.
DEV = bool(os.environ.get("KLIMAPANEL_DEV"))
CARD_FILE = "klimapanel-card.js"


class SettingsStore:
    """Settings in .storage (part of every Home Assistant backup): shared, or one user's own copy."""

    def __init__(self, hass: HomeAssistant, user_id: str | None = None) -> None:
        self.hass = hass
        self.user_id = user_id
        key = f"{STORAGE_KEY}.user_{user_id}" if user_id else STORAGE_KEY
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, key)
        self.data: dict[str, Any] = {}
        self.revision = 0

    async def async_load(self) -> bool:
        data = await self._store.async_load()
        self.data = data or {}
        return data is not None

    async def async_save(self, data: dict[str, Any]) -> None:
        self.data = data
        self.revision += 1
        await self._store.async_save(data)
        async_dispatcher_send(self.hass, SIGNAL_SETTINGS_UPDATED, self.user_id, self.revision)

    async def async_remove(self) -> None:
        await self._store.async_remove()


class PanelSettings:
    """The shared settings plus each user's own copy (loaded when first asked for)."""

    def __init__(self, shared: SettingsStore) -> None:
        self.shared = shared
        self.personal: dict[str, SettingsStore | None] = {}
        self.language = "auto"

    def result(self, store: SettingsStore, is_admin: bool) -> dict[str, Any]:
        """What the frontend gets: the settings and what this user may do with them."""
        return {
            "settings": store.data,
            "revision": store.revision,
            "personal": store.user_id is not None,
            "can_edit": store.user_id is not None or is_admin,
            "language": self.language,
        }

    async def async_personal(self, hass: HomeAssistant, user_id: str) -> SettingsStore | None:
        if user_id not in self.personal:
            store = SettingsStore(hass, user_id)
            self.personal[user_id] = store if await store.async_load() else None
        return self.personal[user_id]

    async def async_for(self, hass: HomeAssistant, user_id: str) -> SettingsStore:
        return await self.async_personal(hass, user_id) or self.shared


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the websocket commands once."""
    websocket_api.async_register_command(hass, ws_settings_get)
    websocket_api.async_register_command(hass, ws_settings_save)
    websocket_api.async_register_command(hass, ws_settings_personal)
    websocket_api.async_register_command(hass, ws_settings_subscribe)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Load the settings, serve the frontend and add the sidebar panel."""
    shared = SettingsStore(hass)
    await shared.async_load()
    hass.data[DOMAIN] = PanelSettings(shared)
    hass.data[DOMAIN].language = entry.options.get(CONF_LANGUAGE, "auto")

    # Once per start: the build id stays in the path until the next restart, and reloading the
    # entry (after changing the options) adds no second route.
    build = hass.data.get(f"{DOMAIN}_static")
    if not build:
        build = await hass.async_add_executor_job(_build_id)
        await hass.http.async_register_static_paths(
            [StaticPathConfig(f"{STATIC_URL}/{build}", str(FRONTEND_DIR), cache_headers=not DEV)]
        )
        hass.data[f"{DOMAIN}_static"] = build
        # The Lovelace card comes with the integration: no entry under "Resources" needed.
        if (FRONTEND_DIR / CARD_FILE).is_file():
            frontend.add_extra_js_url(hass, f"{STATIC_URL}/{build}/{CARD_FILE}")

    options = entry.options
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="klimapanel-panel",
        frontend_url_path=PANEL_URL,
        module_url=f"{STATIC_URL}/{build}/klimapanel.js",
        sidebar_title=options.get(CONF_TITLE) or DEFAULT_TITLE,
        sidebar_icon=options.get(CONF_ICON) or DEFAULT_ICON,
        require_admin=bool(options.get(CONF_ADMIN_ONLY, False)),
        config={"version": VERSION, "language": options.get(CONF_LANGUAGE, "auto")},
    )
    entry.async_on_unload(entry.add_update_listener(_options_changed))
    return True


async def _options_changed(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Remove the panel. The static path stays until the next restart (Home Assistant cannot remove one)."""
    frontend.async_remove_panel(hass, PANEL_URL)
    hass.data.pop(DOMAIN, None)
    return True


def _build_id() -> str:
    """Version plus a hash of the files, so browsers fetch new code after an update."""
    if DEV:
        return "dev"
    digest = hashlib.sha1(VERSION.encode())
    for file in sorted(FRONTEND_DIR.rglob("*.js")):
        stat = file.stat()
        digest.update(f"{file.name}{stat.st_mtime_ns}{stat.st_size}".encode())
    return f"{VERSION}-{digest.hexdigest()[:8]}"


def _settings(hass: HomeAssistant) -> PanelSettings | None:
    return hass.data.get(DOMAIN)


def _not_loaded(connection: websocket_api.ActiveConnection, msg: dict) -> None:
    connection.send_error(msg["id"], "not_loaded", "KlimaPanel is not set up")


@websocket_api.websocket_command({vol.Required("type"): "klimapanel/settings/get"})
@websocket_api.async_response
async def ws_settings_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """The settings this user sees: their own copy if they have one, else the shared ones."""
    ps = _settings(hass)
    if ps is None:
        return _not_loaded(connection, msg)
    store = await ps.async_for(hass, connection.user.id)
    connection.send_result(msg["id"], ps.result(store, connection.user.is_admin))


@websocket_api.websocket_command(
    {vol.Required("type"): "klimapanel/settings/save", vol.Required("settings"): dict}
)
@websocket_api.async_response
async def ws_settings_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """Save: the shared settings only for admins, a user's own copy for that user."""
    ps = _settings(hass)
    if ps is None:
        return _not_loaded(connection, msg)
    store = await ps.async_for(hass, connection.user.id)
    if store.user_id is None and not connection.user.is_admin:
        connection.send_error(msg["id"], "unauthorized", "Only administrators can change the shared settings")
        return
    await store.async_save(msg["settings"])
    connection.send_result(msg["id"], {"revision": store.revision})


@websocket_api.websocket_command(
    {vol.Required("type"): "klimapanel/settings/personal", vol.Required("enabled"): bool}
)
@websocket_api.async_response
async def ws_settings_personal(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """Switch the user's own settings on (starting from the shared ones) or off (back to shared)."""
    ps = _settings(hass)
    if ps is None:
        return _not_loaded(connection, msg)
    user_id = connection.user.id
    own = await ps.async_personal(hass, user_id)
    if msg["enabled"] and own is None:
        own = SettingsStore(hass, user_id)
        ps.personal[user_id] = own
        await own.async_save(copy.deepcopy(ps.shared.data))
    elif not msg["enabled"] and own is not None:
        ps.personal[user_id] = None
        await own.async_remove()
        async_dispatcher_send(hass, SIGNAL_SETTINGS_UPDATED, user_id, ps.shared.revision)
    store = await ps.async_for(hass, user_id)
    connection.send_result(msg["id"], ps.result(store, connection.user.is_admin))


@websocket_api.websocket_command({vol.Required("type"): "klimapanel/settings/subscribe"})
@callback
def ws_settings_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """Tell open screens when another screen saved new settings."""
    user_id = connection.user.id

    @callback
    def forward(rphljd: str | None, revision: int) -> None:
        ps = _settings(hass)
        if ps is None:
            return
        own = ps.personal.get(user_id)
        # Someone else's own copy is not for this screen; neither are the shared ones while this user has their own.
        if rphljd is not None and rphljd != user_id:
            return
        if rphljd is None and own is not None:
            return
        store = own if own is not None else ps.shared
        connection.send_message(
            websocket_api.event_message(msg["id"], {"settings": store.data, "revision": revision})
        )

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(hass, SIGNAL_SETTINGS_UPDATED, forward)
    connection.send_result(msg["id"])
