import React, { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { parseSignature, type SignatureStroke } from '@sitesync/shared';

/** Renders captured pen strokes. Coordinates are already in the view's space. */
export function SignatureSketch({
  strokes,
  color = '#1c1028',
  style,
}: {
  strokes: SignatureStroke[];
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={style} pointerEvents="none">
      {strokes.map((stroke, strokeIndex) => {
        if (stroke.length === 1) {
          const point = stroke[0];
          return (
            <View
              key={`${strokeIndex}-dot`}
              style={{
                position: 'absolute',
                left: point.x - 2,
                top: point.y - 2,
                width: 4,
                height: 4,
                borderRadius: 2,
                backgroundColor: color,
              }}
            />
          );
        }
        return stroke.slice(1).map((point, pointIndex) => {
          const prev = stroke[pointIndex];
          const dx = point.x - prev.x;
          const dy = point.y - prev.y;
          const length = Math.hypot(dx, dy);
          if (length < 0.5) return null;
          return (
            <View
              key={`${strokeIndex}-${pointIndex}`}
              style={{
                position: 'absolute',
                left: (prev.x + point.x) / 2 - length / 2,
                top: (prev.y + point.y) / 2 - 1.25,
                width: length,
                height: 2.5,
                borderRadius: 2,
                backgroundColor: color,
                transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
              }}
            />
          );
        });
      })}
    </View>
  );
}

/** Fits a stored sign-off into the available width. */
export function SignaturePreview({ raw, maxHeight = 160 }: { raw?: string | null; maxHeight?: number }) {
  const parsed = parseSignature(raw);
  const [width, setWidth] = useState(0);
  if (!parsed) return null;
  const scale = width > 0 ? width / parsed.width : 1;
  const strokes = parsed.strokes.map((stroke) =>
    stroke.map((point) => ({ x: point.x * scale, y: point.y * scale }))
  );
  const height = Math.min(maxHeight, Math.max(72, parsed.height * (width > 0 ? scale : 1)));
  return (
    <View
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        if (next > 0 && Math.abs(next - width) > 1) setWidth(next);
      }}
      style={{
        height,
        backgroundColor: '#faf8fc',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#e0d6ea',
        overflow: 'hidden',
      }}
    >
      <SignatureSketch strokes={strokes} style={{ flex: 1 }} />
    </View>
  );
}
