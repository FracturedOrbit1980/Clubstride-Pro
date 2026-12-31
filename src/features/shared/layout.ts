import { useWindowDimensions } from 'react-native';
import { layoutFromSize, type AppLayout } from './layoutSize';

export {
  CONTENT_MAX,
  DESKTOP_AT,
  PHONE_MAX,
  SPLIT_AT,
  TABLET_MAX,
  layoutFromSize,
  type AppLayout,
  type LayoutKind,
} from './layoutSize';

export function useAppLayout(): AppLayout {
  const { width, height } = useWindowDimensions();
  return layoutFromSize(width, height);
}
