import { Alert, List } from '@mantine/core';

import { useApp } from '../state/app-store';

/** Problems with library files and content: always shown, never swallowed. */
export function IssuesAlert() {
  const issues = useApp((state) => state.issues);

  if (issues.length === 0) {
    return null;
  }

  return (
    <Alert color="orange" title={`${issues.length} problem${issues.length === 1 ? '' : 's'} in this library`}>
      <List size="sm">
        {issues.map((issue) => (
          <List.Item key={`${issue.source}:${issue.message}`}>
            <b>{issue.source}</b>: {issue.message}
          </List.Item>
        ))}
      </List>
    </Alert>
  );
}
