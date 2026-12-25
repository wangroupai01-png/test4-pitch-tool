// A lost response does not tell us whether the server committed the result.
// Let the user retry only for operations whose server-side rewards are idempotent.
export async function withSaveDeadline<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('等待保存结果超时，请重试。')), 15_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
