import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useRef, useState } from 'react';
import { Image, PanResponder, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { changedCrop, MAX_ZOOM, sideOf, turnedCrop, wholeOf, type Crop } from '../logic/crop.ts';
import { Button, IconButton, PageBar, Row, Secondary, useBack } from './components.tsx';
import { CARD_RADIUS, useColors } from './theme.ts';

const PHOTO_SIZE = 384;

export type Picture = { uri: string; width: number; height: number };

/** The picture the right way up, and smaller if it is large. */
export async function readPicture({ uri, width, height }: Picture): Promise<Picture> {
  const image = ImageManipulator.manipulate(uri);
  if (Math.min(width, height) > 1080) image.resize(width < height ? { width: 1080 } : { height: 1080 });
  return (await image.renderAsync()).saveAsync({ compress: 0.95, format: SaveFormat.JPEG });
}

/** Lets the user move, zoom and rotate a new [picture] before it becomes the profile photo. */
export function PhotoEditor({ picture, onCancel, onSave }: {
  picture: Picture;
  onCancel: () => void;
  /** Gets a small square JPEG as base64. */
  onSave: (photo: string) => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [uri, setUri] = useState(picture.uri);
  const [crop, setCrop] = useState(() => wholeOf(picture.width, picture.height));
  const [working, setWorking] = useState(false);
  const start = useRef(crop);
  useBack(onCancel);

  const size = Math.min(window.width - insets.left - insets.right - 32, window.height - insets.top - insets.bottom - 240);
  const side = sideOf(crop);
  const scale = size / side;

  const latest = useRef({ crop, size });
  latest.current = { crop, size };
  // One finger moves the picture and two fingers zoom.
  const fingers = useRef(0);
  const apart = useRef(1);
  const from = useRef({ dx: 0, dy: 0 });
  const [touch] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => (fingers.current = 0),
      onPanResponderMove: ({ nativeEvent: { touches } }, { dx, dy }) => {
        const distance = touches.length < 2 ? 1 : Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
        if (touches.length !== fingers.current) {
          // Starts again from here when a finger is added or lifted.
          fingers.current = touches.length;
          start.current = latest.current.crop;
          apart.current = Math.max(1, distance);
          from.current = { dx, dy };
          return;
        }
        const { size: frame } = latest.current;
        setCrop(touches.length < 2
          ? changedCrop(start.current, (dx - from.current.dx) / frame, (dy - from.current.dy) / frame)
          : changedCrop(start.current, 0, 0, (start.current.zoom * distance) / apart.current));
      },
    }),
  );

  async function work(run: () => Promise<void>) {
    setWorking(true);
    await run().catch(() => {});
    setWorking(false);
  }

  const turn = () =>
    work(async () => {
      const turned = await (await ImageManipulator.manipulate(uri).rotate(90).renderAsync())
        .saveAsync({ compress: 0.95, format: SaveFormat.JPEG });
      setUri(turned.uri);
      setCrop(turnedCrop);
    });

  const save = () =>
    work(async () => {
      const width = Math.max(1, Math.floor(side));
      const originX = Math.min(Math.max(0, Math.floor(crop.x - side / 2)), crop.width - width);
      const originY = Math.min(Math.max(0, Math.floor(crop.y - side / 2)), crop.height - width);
      const image = await ImageManipulator.manipulate(uri)
        .crop({ originX, originY, width, height: width })
        .resize({ width: PHOTO_SIZE, height: PHOTO_SIZE })
        .renderAsync();
      onSave((await image.saveAsync({ base64: true, compress: 0.9, format: SaveFormat.JPEG })).base64!);
    });

  const r = size / 2;
  return (
    <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <PageBar title="Edit photo" onBack={onCancel}>
        <Button kind="text" label="Save" onPress={save} disabled={working} />
      </PageBar>
      <View style={{ flex: 1, padding: 16, gap: 20, alignItems: 'center', justifyContent: 'center' }}>
          <View
            {...touch.panHandlers}
            accessible
            accessibilityLabel="Your photo"
            style={{ width: size, height: size, borderRadius: CARD_RADIUS, overflow: 'hidden' }}
          >
            <Image
              source={{ uri }}
              fadeDuration={0}
              style={{
                position: 'absolute', width: crop.width * scale, height: crop.height * scale,
                left: (side / 2 - crop.x) * scale, top: (side / 2 - crop.y) * scale,
              }}
            />
            {/* What is outside the circle isn't seen in the profile. */}
            <Svg width={size} height={size} pointerEvents="none">
              <Path
                d={`M0,0H${size}V${size}H0ZM${r},0A${r},${r} 0 1,0 ${r},${size}A${r},${r} 0 1,0 ${r},0Z`}
                fill={colors.background} fillOpacity={0.7} fillRule="evenodd"
              />
              <Circle cx={r} cy={r} r={r - 1} stroke={colors.onSurface} strokeWidth={1} fill="none" />
            </Svg>
          </View>
        <Secondary>Drag to move. Pinch or slide to zoom.</Secondary>
        <Row style={{ gap: 12 }}>
          <ZoomSlider crop={crop} onChange={(zoom) => setCrop((old) => changedCrop(old, 0, 0, zoom))} />
          <IconButton icon="rotate" label="Rotate" onPress={turn} disabled={working} />
        </Row>
      </View>
    </View>
  );
}

function ZoomSlider({ crop, onChange }: { crop: Crop; onChange: (zoom: number) => void }) {
  const colors = useColors();
  const width = useRef(1);
  const change = useRef(onChange);
  change.current = onChange;
  const from = useRef(0);
  const [touch] = useState(() => {
    const zoomAt = (x: number) => change.current(1 + ((MAX_ZOOM - 1) * (x - 10)) / Math.max(1, width.current - 20));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        from.current = e.nativeEvent.locationX;
        zoomAt(from.current);
      },
      onPanResponderMove: (_, { dx }) => zoomAt(from.current + dx),
    });
  });
  const part = (crop.zoom - 1) / (MAX_ZOOM - 1);
  return (
    <View
      {...touch.panHandlers}
      onLayout={(e) => (width.current = e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel="Zoom"
      accessibilityRole="adjustable"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(crop.zoom + (e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5))}
      style={{ flex: 1, height: 48, justifyContent: 'center', paddingHorizontal: 10 }}
    >
      <View pointerEvents="none" style={{ height: 4, borderRadius: 2, backgroundColor: colors.track }}>
        <View style={{ height: 4, borderRadius: 2, width: `${part * 100}%`, backgroundColor: colors.primary }} />
        <View
          style={{
            position: 'absolute', left: `${part * 100}%`, top: -8, marginLeft: -10, width: 20, height: 20, borderRadius: 10,
            backgroundColor: colors.primary,
          }}
        />
      </View>
    </View>
  );
}
