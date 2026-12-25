import { describe, expect, it } from 'vitest';
import {
  MOBILE_PRIMARY_ITEMS,
  MOBILE_SECONDARY_ITEMS,
  NAV_ITEMS,
  NAV_SECTIONS,
} from '@/lib/navigation';

describe('navigation configuration', () => {
  it('groups every nav item into NAV_SECTIONS without duplicates', () => {
    const grouped = NAV_SECTIONS.flatMap((section) => section.items.map((item) => item.href));
    const all = NAV_ITEMS.map((item) => item.href);

    expect(grouped).toHaveLength(all.length);
    expect(new Set(grouped)).toEqual(new Set(all));
  });

  it('partitions mobile primary and secondary nav items cleanly', () => {
    const primary = MOBILE_PRIMARY_ITEMS.map((item) => item.href);
    const secondary = MOBILE_SECONDARY_ITEMS.map((item) => item.href);
    const all = NAV_ITEMS.map((item) => item.href);

    expect(primary).toHaveLength(4);
    expect(primary.length + secondary.length).toBe(all.length);
    expect(new Set([...primary, ...secondary])).toEqual(new Set(all));
  });
});
