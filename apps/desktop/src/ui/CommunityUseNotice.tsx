import { Text } from '@mantine/core';

/**
 * Paizo's Community Use Policy notice, worded as the policy requires. It must be visible wherever Paizo content is
 * shown, so the app footer carries it on every screen.
 */
export const COMMUNITY_USE_NOTICE =
  "PF2e Character Manager uses trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy " +
  '(paizo.com/licenses/communityuse). We are expressly prohibited from charging you to use or access this content. ' +
  'PF2e Character Manager is not published, endorsed, or specifically approved by Paizo. For more information about ' +
  "Paizo's Community Use Policy, please visit paizo.com/licenses/communityuse. For more information about Paizo Inc. " +
  'and Paizo products, please visit paizo.com.';

export function CommunityUseNotice({ compact = false }: { readonly compact?: boolean }) {
  return compact ? (
    <Text size="xs" c="dimmed" lh="34px" truncate title={COMMUNITY_USE_NOTICE}>
      Unofficial fan project, free under Paizo&apos;s Community Use Policy; not published, endorsed, or specifically
      approved by Paizo. Rules content under the ORC License and OGL 1.0a — see About &amp; licences.
    </Text>
  ) : (
    <Text size="sm">{COMMUNITY_USE_NOTICE}</Text>
  );
}
