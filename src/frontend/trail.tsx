import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Inline, Spinner, Text } from '@forge/react';
import type { Trail } from '../shared/types';
import { call } from './call';
import { TrailBody } from './ui/trail-view';

function App() {
  const [trail, setTrail] = useState<Trail | null>(null);

  useEffect(() => {
    call<Trail>('getTrail')
      .then(setTrail)
      .catch(() => setTrail({ mode: 'error', message: 'Squawk Trail could not load right now. Refresh the page to try again.' }));
  }, []);

  if (!trail) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" label="Loading" />
        <Text color="color.text.subtle">Reading this aircraft's history…</Text>
      </Inline>
    );
  }
  return <TrailBody trail={trail} />;
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
