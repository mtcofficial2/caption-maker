<script lang="ts">
  let dialog = $state<HTMLDialogElement | null>(null);
  let message = $state('');
  let label = $state('Continue');
  let pending: ((ok: boolean) => void) | null = null;

  export function ask(nextMessage: string, nextLabel = 'Continue') {
    message = nextMessage;
    label = nextLabel;
    dialog?.showModal();
    return new Promise<boolean>((resolve) => {
      pending = resolve;
    });
  }

  function finish() {
    const ok = dialog?.returnValue === 'ok';
    pending?.(ok);
    pending = null;
  }
</script>

<dialog bind:this={dialog} onclose={finish} aria-labelledby="confirm-title">
  <form method="dialog">
    <p id="confirm-title">{message}</p>
    <div class="button-row">
      <button class="ghost" value="cancel">Cancel</button>
      <button class="primary" class:danger={label.toLowerCase() === 'remove'} value="ok">{label}</button>
    </div>
  </form>
</dialog>
