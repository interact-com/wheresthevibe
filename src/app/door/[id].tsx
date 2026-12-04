import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { Button, CenterMessage } from '@/components/ui';
import { setPendingRedirect } from '@/lib/pendingRedirect';
import { useAuth, useDoor } from '@/lib/store';
import { errorMessage } from '@/lib/errors';

// Opened from the host's door-team link: /door/<event id>?code=<door code>.
export default function JoinDoorTeam() {
  const { id, code } = useLocalSearchParams<{ id: string; code?: string }>();
  const { signedIn } = useAuth();
  const { joinDoorTeam } = useDoor();
  const [error, setError] = useState<string | null>(null);
  const tried = useRef(false);

  useEffect(() => {
    if (!signedIn || !id || tried.current) return;
    tried.current = true;
    joinDoorTeam(id, code ?? '')
      .then(() => router.replace({ pathname: '/host/[id]/scanner', params: { id } }))
      .catch((e) => setError(errorMessage(e, 'Could not join the door team')));
  }, [signedIn, id, code, joinDoorTeam]);

  if (!signedIn) {
    return (
      <CenterMessage
        title="Scan tickets at the door"
        body="The host added you to their door team. Sign in with your email to start scanning."
        action={
          <Button
            title="Sign in"
            onPress={() => {
              setPendingRedirect(`/door/${id}?code=${encodeURIComponent(code ?? '')}`);
              router.replace('/onboarding');
            }}
          />
        }
      />
    );
  }
  if (error) {
    return <CenterMessage title="Couldn’t join the door team" body={error} action={<Button title="Go to the app" onPress={() => router.replace('/')} />} />;
  }
  return <CenterMessage title="Joining the door team…" />;
}
