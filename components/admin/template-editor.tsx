'use client';

import { useFormState, useFormStatus } from 'react-dom';

import { updateAgentTemplate, type TemplateFormState } from '@/lib/actions/admin';
import type { AgentTemplateRow } from '@/types';

const INITIAL_STATE: TemplateFormState = {};

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? 'Enregistrement…' : 'Enregistrer'}
    </button>
  );
}

/** Édition du prompt système d'un agent du catalogue. */
export function TemplateEditor({ template }: { template: AgentTemplateRow }) {
  const [state, formAction] = useFormState(updateAgentTemplate, INITIAL_STATE);

  return (
    <form action={formAction} className="template-editor">
      <input type="hidden" name="slug" value={template.slug} />
      <textarea
        name="system_prompt"
        defaultValue={template.system_prompt}
        rows={12}
        spellCheck={false}
      />
      <div className="template-editor-foot">
        <span className="list-meta">
          {template.system_prompt.length} caractères · appliqué aux prochaines organisations
        </span>
        <SaveButton />
      </div>
      {state.error ? <div className="auth-error">{state.error}</div> : null}
      {state.notice ? <div className="auth-notice">{state.notice}</div> : null}
    </form>
  );
}
