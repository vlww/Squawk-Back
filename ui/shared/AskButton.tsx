import React, { useState } from 'react';
import { askSquawkBox } from './api';
import { EagleHead } from './brand';

/** "Ask Squawk Box": opens Rovo Chat directly on our agent. */
export function AskButton({ prompt, variant = 'gold', label = 'Ask Squawk Box' }: { prompt?: string; variant?: 'gold' | 'quiet'; label?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="sb-ask-wrap">
      <button
        type="button"
        className={`sb-ask sb-ask--${variant}`}
        onClick={async () => setFailed(!(await askSquawkBox(prompt)))}
        title={prompt ? `Opens Rovo Chat with Squawk Box: “${prompt}”` : 'Opens Rovo Chat with the Squawk Box agent'}
      >
        <EagleHead size={18} />
        {label}
      </button>
      {failed && (
        <span className="sb-ask-help" role="status">
          Open <b>Ask Rovo</b> (top bar), click the agent name at the top of the chat, search <b>Squawk Box</b>.
        </span>
      )}
    </span>
  );
}
