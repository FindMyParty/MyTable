import { AppShell } from '@mytable/core';
import { AccountMenu } from './account/AccountMenu.jsx';

export default function Workspace({ user }) {
  return <AppShell headerExtra={<AccountMenu user={user} />} />;
}
