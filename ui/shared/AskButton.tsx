import React, { useState } from 'react';
import { askSquawkBox } from './api';
import { EAGLE_URL } from './kit';

/** "Ask Squawk Box": opens Rovo Chat directly on our agent, with the question filled in. */
export function AskButton({ prompt, variant = 'gold', label = 'Ask Squawk Box' }: { prompt?: string; variant?: 'gold' | 'quiet'; label?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="ask-wrap">
      <button
        type="button"
        className={`ask ask--${variant}`}
        onClick={async () => setFailed(!(await askSquawkBox(prompt)))}
        title={prompt ? `Opens Rovo Chat: “${prompt}”` : 'Opens Rovo Chat with Squawk Box'}
      >
        <img src={EAGLE_URL} alt="" aria-hidden />
        {label}
      </button>
      {failed && (
        <span className="ask-help" role="status">
          Open Ask Rovo, then pick Squawk Box from the agent menu.
        </span>
      )}
    </span>
  );
}
