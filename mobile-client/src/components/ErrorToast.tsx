import { useStore } from '../store/gameStore.ts';

export default function ErrorToast() {
  const error = useStore((s) => s.error);
  if (!error) return null;
  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-sm">
      <div className="bg-accent-red/20 border border-accent-red text-accent-red px-4 py-2.5 rounded-lg backdrop-blur-md text-sm text-center">
        {error}
      </div>
    </div>
  );
}
