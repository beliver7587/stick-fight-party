import { useGameStore } from '../store/gameStore.ts';

export default function ErrorToast() {
  const error = useGameStore((s) => s.error);
  if (!error) return null;
  return (
    <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 animate-shake">
      <div className="bg-accent-red/20 border border-accent-red text-accent-red px-6 py-3 rounded-lg backdrop-blur-md font-medium shadow-lg">
        {error}
      </div>
    </div>
  );
}
