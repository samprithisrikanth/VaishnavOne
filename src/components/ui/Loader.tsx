import { Flower2 } from 'lucide-react';

export function Loader({ screen = false }: { screen?: boolean }) {
  return (
    <span className={screen ? 'vo-loader vo-loader-screen' : 'vo-loader'} role="status" aria-label="Loading">
      <span className="vo-orbit" aria-hidden="true"><Flower2 strokeWidth={1.8} /></span>
    </span>
  );
}
