// "Server is waking up" message: appears when a request has waited 3 seconds (free hosting sleeps when idle).
import { useEffect, useState } from 'react';
import { onServerSlow } from './api';
import { useLanguage } from './language.jsx';

export default function WakeBanner() {
  const [slow, setSlow] = useState(false);
  const { language } = useLanguage();
  useEffect(() => onServerSlow(setSlow), []);
  if (!slow) return null;
  return <div className="wake-banner" role="status" aria-live="polite">
    <span className="wake-dot" aria-hidden="true" />
    <span>{language === 'gu'
      ? <><b>સર્વર ચાલુ થઈ રહ્યું છે, કૃપા કરી રાહ જુઓ…</b><small>પહેલી વાર ખોલતાં 30–50 સેકન્ડ લાગી શકે છે.</small></>
      : <><b>Server is waking up, please wait…</b><small>The first visit can take 30–50 seconds.</small></>}</span>
  </div>;
}
