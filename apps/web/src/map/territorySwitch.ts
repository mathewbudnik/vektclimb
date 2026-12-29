// Territory on or off on the climber's map (owner 2026-12-29: "toggle and see just the gym base as is ... the simple kind of
// gray walls with the line on top"). On unless the climber turned it off; kept on the phone.
import { useCallback, useState } from 'react';

const KEY = 'vekt.map.territory';
const read = (): boolean => {
  try {
    return window.localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
};

export function useTerritorySwitch(): [boolean, () => void] {
  const [on, setOn] = useState(read);
  const flip = useCallback(() => {
    setOn((was) => {
      try {
        window.localStorage.setItem(KEY, was ? '0' : '1');
      } catch {
        // Storage is off: the choice lasts until the page is left.
      }
      return !was;
    });
  }, []);
  return [on, flip];
}
