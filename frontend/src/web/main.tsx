import { createRoot } from 'react-dom/client'
import { isPhone } from './phone'
const module = location.pathname === '/privacy' ? import('./admin/Privacy')
  : isPhone() && !/^\/admin(?:\/|$)/.test(location.pathname) ? import('./PhoneNotice')
    : import('./public')
void module.then(({ default: Page }) => createRoot(document.getElementById('root')!).render(<Page />))
