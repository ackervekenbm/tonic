import { i18n } from '@lingui/core';
import { messages } from './locales/en/messages.po';

// English only for now; strings live in the catalog so translations can be added later.
i18n.loadAndActivate({ locale: 'en', messages });

export { i18n };
