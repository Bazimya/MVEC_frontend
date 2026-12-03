import { useEffect, useState } from 'react';

/** True while the CSS media query matches. */
export default function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = (e) => setMatches(e.matches);
    setMatches(list.matches);
    if (list.addEventListener) list.addEventListener('change', onChange);
    else list.addListener(onChange); // Safari <14
    return () => {
      if (list.removeEventListener) list.removeEventListener('change', onChange);
      else list.removeListener(onChange);
    };
  }, [query]);
  return matches;
}
