// Home prefers the original salon. Explicit partner links never switch to a different branch.
export async function salonEntry(request, slug) {
  try {
    return await request('showcase', { slug: slug || 'branch-1' });
  } catch (error) {
    if (slug || error.status !== 404) throw error;
    const { salons } = await request('directory', {});
    if (!salons.length) throw Error('Сейчас нет салонов, доступных для записи.');
    return request('showcase', { slug: salons[0].id });
  }
}
