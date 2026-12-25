import { beforeEach, describe, expect, it, vi } from 'vitest';

const { from, query } = vi.hoisted(() => {
  const query: any = {};
  for (const name of ['select', 'neq', 'ilike', 'eq', 'or', 'order']) query[name] = vi.fn(() => query);
  query.limit = vi.fn();
  return { from: vi.fn(() => query), query };
});
vi.mock('../lib/supabase', () => ({ supabase: { from } }));
vi.mock('../services/settlementService', () => ({ respondToPk: vi.fn(), settlePkScore: vi.fn() }));
import { getChallenges, getFriendList, searchUsers } from './friendService';

describe('friend lookup and failure handling', () => {
  beforeEach(() => vi.clearAllMocks());

  it('searches the complete username index on the server and returns no unrelated users', async () => {
    query.limit.mockResolvedValue({ data: [], error: null });
    await expect(searchUsers('  missing-user  ', 'me')).resolves.toEqual([]);
    expect(query.ilike).toHaveBeenCalledWith('username', '%missing-user%');
    expect(query.limit).toHaveBeenCalledWith(20);
    expect(from).toHaveBeenCalledTimes(1);
  });

  it('escapes wildcard characters in literal username searches', async () => {
    query.limit.mockResolvedValue({ data: [], error: null });
    await searchUsers('a%b_c', 'me');
    expect(query.ilike).toHaveBeenCalledWith('username', '%a\\%b\\_c%');
  });

  it('propagates search and list outages instead of reporting an empty account', async () => {
    query.limit.mockResolvedValue({ data: null, error: new Error('offline') });
    await expect(searchUsers('Alice', 'me')).rejects.toThrow('offline');
    query.or.mockResolvedValueOnce({ data: null, error: new Error('offline') });
    await expect(getFriendList('me')).rejects.toThrow('offline');
    await expect(getChallenges('me')).rejects.toThrow('offline');
  });
});
