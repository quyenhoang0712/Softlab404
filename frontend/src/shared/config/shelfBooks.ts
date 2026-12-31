/** A book on the shelf. Its lessons are the files of `src/shared/content/<id>/`. */
export interface ShelfBook {
  id: string
  /** As it is called, and blocked on its cover. */
  name: string
  /** Under the name, on the cover and the spine. */
  title: { en: string; vi: string }
  /** What one lesson of it is called, before its number. */
  unit: { en: string; vi: string }
  /** On its title page, after how many lessons it has. */
  about: { en: string; vi: string }
  /** Its cloth or leather, on the shelf and on the cover of the open book. */
  color: string
  /** Bound in leather; else in cloth. */
  leather: boolean
}

/** The books in the order they stand, from the left. */
export const SHELF_BOOKS: readonly ShelfBook[] = [
  {
    id: 'ai20k',
    name: 'AI20K',
    title: { en: 'AI, day by day', vi: 'Học AI từng ngày' },
    unit: { en: 'Day', vi: 'Ngày' },
    about: { en: 'days, one idea each, explained plainly with examples.', vi: 'ngày học, mỗi ngày một ý, giải thích dễ hiểu và có ví dụ.' },
    color: '#2f6450',
    leather: false,
  },
  {
    id: 'python',
    name: 'Python',
    title: { en: 'For AI engineers', vi: 'Cho AI Engineer' },
    unit: { en: 'Lesson', vi: 'Bài' },
    about: { en: 'lessons, from the first line of code to an AI assistant that runs.', vi: 'bài, từ dòng code đầu tiên tới một trợ lý AI chạy được.' },
    color: '#355069',
    leather: true,
  },
  {
    id: 'cv',
    name: 'Computer Vision',
    title: { en: 'From pixels to 3D', vi: 'Từ pixel tới 3D' },
    unit: { en: 'Lesson', vi: 'Bài' },
    about: { en: 'lessons on how machines see: from one pixel, through deep networks, to 3D and pictures made up.', vi: 'bài về cách máy nhìn: từ một pixel, qua mạng học sâu, tới 3D và máy tự vẽ ảnh.' },
    color: '#6b2f3a',
    leather: false,
  },
]

export const shelfBook = (id: string) => SHELF_BOOKS.find(book => book.id === id)
