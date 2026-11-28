"use client";

import { useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { postReply, type FormState } from "@/app/notes/actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn--small" disabled={pending}>
      {pending ? "Sending…" : "Reply"}
    </button>
  );
}

export default function ReplyForm({ noteId }: { noteId: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action] = useFormState<FormState, FormData>(async (prev, fd) => {
    const res = await postReply(prev, fd);
    if (res?.kind === "ok") formRef.current?.reset();
    return res;
  }, null);
  const id = `r-${noteId}`;

  return (
    <form ref={formRef} action={action} className="reply-form">
      <input type="hidden" name="parent_id" value={noteId} />
      <label htmlFor={id} className="sr-only">
        Your reply
      </label>
      <textarea id={id} name="reply" required maxLength={280} rows={2} placeholder="Write something kind…" />
      <div className="reply-form-row">
        <label className="check-label">
          <input type="checkbox" name="anonymous" />
          Anonymous
        </label>
        <Submit />
      </div>
      {state && (
        <div className={state.kind === "crisis" ? "notice notice--crisis" : "status"} role="status" aria-live="polite" data-kind={state.kind}>
          {state.text}
        </div>
      )}
    </form>
  );
}
