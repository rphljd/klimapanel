"""Backend tests: config flow, panel, settings API with its rights, load and unload."""

from homeassistant import config_entries
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL, DATA_PANELS
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.klimapanel.const import DOMAIN, PANEL_URL, STORAGE_KEY


async def _setup(hass: HomeAssistant, options: dict | None = None) -> MockConfigEntry:
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, title="KlimaPanel", data={}, options=options or {})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_config_flow_needs_no_input(hass: HomeAssistant) -> None:
    """One click: the form has no fields and creates the entry."""
    assert await async_setup_component(hass, "http", {})
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert result["type"] is FlowResultType.FORM
    assert not result["data_schema"] or not result["data_schema"].schema
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"] == {}
    assert len(hass.config_entries.async_entries(DOMAIN)) == 1


async def test_second_setup_is_refused(hass: HomeAssistant) -> None:
    await _setup(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "single_instance_allowed"


async def test_panel_and_card_registered(hass: HomeAssistant) -> None:
    await _setup(hass)
    panel = hass.data[DATA_PANELS][PANEL_URL]
    assert panel.sidebar_title == "KlimaPanel"
    assert panel.require_admin is False
    custom = panel.config["_panel_custom"]
    assert custom["name"] == "klimapanel-panel"
    assert custom["module_url"].endswith("/klimapanel.js")
    assert any(url.endswith("/klimapanel-card.js") for url in hass.data[DATA_EXTRA_MODULE_URL].urls)


async def test_frontend_is_served(hass: HomeAssistant, hass_client) -> None:
    await _setup(hass)
    url = hass.data[DATA_PANELS][PANEL_URL].config["_panel_custom"]["module_url"]
    client = await hass_client()
    for path in (url, url.replace("klimapanel.js", "klimapanel-card.js"), url.replace("klimapanel.js", "lib/model.js")):
        resp = await client.get(path)
        assert resp.status == 200, path


async def test_options_change_panel(hass: HomeAssistant) -> None:
    entry = await _setup(hass)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"title": "Klima", "icon": "mdi:thermometer", "language": "en", "admin_only": True}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    panel = hass.data[DATA_PANELS][PANEL_URL]
    assert panel.sidebar_title == "Klima"
    assert panel.sidebar_icon == "mdi:thermometer"
    assert panel.require_admin is True
    assert panel.config["language"] == "en"


async def test_unload_and_reload(hass: HomeAssistant) -> None:
    entry = await _setup(hass)
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    assert PANEL_URL not in hass.data[DATA_PANELS]
    assert DOMAIN not in hass.data
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert PANEL_URL in hass.data[DATA_PANELS]


async def test_settings_save_and_load(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json_auto_id({"type": "klimapanel/settings/get"})
    res = await ws.receive_json()
    assert res["success"]
    assert res["result"]["settings"] == {}
    assert res["result"]["can_edit"] is True
    assert res["result"]["personal"] is False
    assert res["result"]["language"] == "auto"

    settings = {"look": {"accent": "blue"}, "thresholds": {"co2": {"good": 700}}}
    await ws.send_json_auto_id({"type": "klimapanel/settings/save", "settings": settings})
    res = await ws.receive_json()
    assert res["success"] and res["result"]["revision"] == 1

    await ws.send_json_auto_id({"type": "klimapanel/settings/get"})
    assert (await ws.receive_json())["result"]["settings"] == settings
    assert hass_storage[STORAGE_KEY]["data"] == settings


async def test_settings_survive_restart(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    hass_storage[STORAGE_KEY] = {"version": 1, "minor_version": 1, "key": STORAGE_KEY, "data": {"staleHours": 6}}
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json_auto_id({"type": "klimapanel/settings/get"})
    assert (await ws.receive_json())["result"]["settings"] == {"staleHours": 6}


async def test_non_admin_may_read_but_not_write(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token, hass_storage) -> None:
    await _setup(hass)
    ws = await hass_ws_client(hass, hass_read_only_access_token)
    await ws.send_json_auto_id({"type": "klimapanel/settings/get"})
    res = await ws.receive_json()
    assert res["success"] and res["result"]["can_edit"] is False

    await ws.send_json_auto_id({"type": "klimapanel/settings/save", "settings": {"staleHours": 1}})
    res = await ws.receive_json()
    assert not res["success"]
    assert res["error"]["code"] == "unauthorized"
    assert STORAGE_KEY not in hass_storage


async def test_personal_copy_for_non_admin(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token, hass_read_only_user, hass_storage) -> None:
    """A user may keep their own copy; it does not touch the shared settings."""
    await _setup(hass)
    admin = await hass_ws_client(hass)
    await admin.send_json_auto_id({"type": "klimapanel/settings/save", "settings": {"staleHours": 12}})
    assert (await admin.receive_json())["success"]

    ws = await hass_ws_client(hass, hass_read_only_access_token)
    await ws.send_json_auto_id({"type": "klimapanel/settings/personal", "enabled": True})
    res = await ws.receive_json()
    assert res["result"]["personal"] is True and res["result"]["can_edit"] is True
    assert res["result"]["settings"] == {"staleHours": 12}

    await ws.send_json_auto_id({"type": "klimapanel/settings/save", "settings": {"staleHours": 3}})
    assert (await ws.receive_json())["success"]
    own_key = f"{STORAGE_KEY}.user_{hass_read_only_user.id}"
    assert hass_storage[own_key]["data"] == {"staleHours": 3}
    assert hass_storage[STORAGE_KEY]["data"] == {"staleHours": 12}

    await admin.send_json_auto_id({"type": "klimapanel/settings/get"})
    assert (await admin.receive_json())["result"]["settings"] == {"staleHours": 12}

    await ws.send_json_auto_id({"type": "klimapanel/settings/personal", "enabled": False})
    res = await ws.receive_json()
    assert res["result"]["personal"] is False
    assert res["result"]["settings"] == {"staleHours": 12}
    assert own_key not in hass_storage


async def test_subscribe_reports_changes(hass: HomeAssistant, hass_ws_client) -> None:
    await _setup(hass)
    one = await hass_ws_client(hass)
    two = await hass_ws_client(hass)
    await one.send_json_auto_id({"type": "klimapanel/settings/subscribe"})
    sub = await one.receive_json()
    assert sub["success"]
    await two.send_json_auto_id({"type": "klimapanel/settings/save", "settings": {"staleHours": 2}})
    assert (await two.receive_json())["success"]
    event = await one.receive_json()
    assert event["type"] == "event"
    assert event["event"] == {"settings": {"staleHours": 2}, "revision": 1}


async def test_api_without_entry(hass: HomeAssistant, hass_ws_client) -> None:
    assert await async_setup_component(hass, DOMAIN, {})
    ws = await hass_ws_client(hass)
    await ws.send_json_auto_id({"type": "klimapanel/settings/get"})
    res = await ws.receive_json()
    assert not res["success"] and res["error"]["code"] == "not_loaded"
