// Gujarati for the admin screens (counter billing, bookkeeping, account book, daily register…).
// Imported by admin.jsx, so these lists download only with the admin bundle.
import { registerAdminTranslations } from './language.jsx';
import './page-translations.js';
import adminUx from './admin-ux-gu.json';
import counterPos from './counter-pos-gu.json';
import accountBook from './account-book-gu.json';
import bookkeeping from './bookkeeping-gu.json';
import counterBills from './counter-bills-gu.json';
import dailyRegister from './daily-register-gu.json';
registerAdminTranslations({ adminUx, counterPos, accountBook, bookkeeping, counterBills, dailyRegister });
