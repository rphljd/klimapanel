"""Config flow: one click, no fields. Options: panel title, icon, language, admin only."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback
from homeassistant.helpers import selector

from .const import (
    CONF_ADMIN_ONLY,
    CONF_ICON,
    CONF_LANGUAGE,
    CONF_TITLE,
    DEFAULT_ICON,
    DEFAULT_TITLE,
    DOMAIN,
    LANGUAGES,
)


class KlimaPanelConfigFlow(ConfigFlow, domain=DOMAIN):
    """Create the single KlimaPanel entry."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(title=DEFAULT_TITLE, data={})
        return self.async_show_form(step_id="user")

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return KlimaPanelOptionsFlow()


class KlimaPanelOptionsFlow(OptionsFlow):
    """Sidebar title and icon, panel language, admin only."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        # self.handler is the entry id; OptionsFlow.config_entry only exists in newer Home Assistant versions.
        entry = self.hass.config_entries.async_get_entry(self.handler)
        current = entry.options if entry else {}
        schema = vol.Schema(
            {
                vol.Required(CONF_TITLE, default=current.get(CONF_TITLE, DEFAULT_TITLE)): str,
                vol.Required(CONF_ICON, default=current.get(CONF_ICON, DEFAULT_ICON)): selector.IconSelector(),
                vol.Required(CONF_LANGUAGE, default=current.get(CONF_LANGUAGE, "auto")): selector.SelectSelector(
                    selector.SelectSelectorConfig(options=LANGUAGES, translation_key="language")
                ),
                vol.Required(CONF_ADMIN_ONLY, default=current.get(CONF_ADMIN_ONLY, False)): bool,
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema)
