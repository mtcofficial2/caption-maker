type Job = () => void;

let job: Job | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

export function onNudge(next: Job) {
  job = next;
}

export function nudge() {
  if (typeof window === 'undefined') return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    job?.();
  }, 800);
}
