import type { ContactSelection } from './api';
import type { ContactFilters } from './contact-lists-api';

export function contactSelectionAfterSearch(selection: ContactSelection): ContactSelection {
  return selection.mode === 'selected' ? selection : { mode: 'selected', ids: [] };
}

export function contactSelectionFilters(
  selection: ContactSelection,
  filters?: ContactFilters,
): ContactFilters | undefined {
  if (selection.mode === 'all') return filters;
  // Explicit picks can span searches, but must stay within the open list.
  return filters?.listId ? { listId: filters.listId } : undefined;
}
