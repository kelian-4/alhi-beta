import '../style.css';
import type { MuseumPeriod } from '../data/catalog';
import { BookOverlay } from './BookOverlay';

const host = document.getElementById('app');
const data = document.getElementById('livre-data');
if (host && data?.textContent) {
  const period = JSON.parse(data.textContent) as MuseumPeriod;
  const base = host.dataset.base ?? '';
  const book = new BookOverlay(host, null, {
    standalone: true,
    closeLabel: '← Accueil',
    onClose: () => {
      window.location.href = `${base}/accueil`;
    },
    links: [
      { label: 'Liste', href: `${base}/promo/${period.id}` },
      { label: 'Visite 3D', href: `${base}/museum` },
    ],
  });
  void book.open(period);
}
