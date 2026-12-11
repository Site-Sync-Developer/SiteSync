import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';

type Point = { x: number; y: number };

/** Touch signature captured as stroke points (stored with the RAMS sign-off). */
export function SignaturePad({ onChange }: { onChange: (data: string | null) => void }) {
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const strokesRef = useRef<Point[][]>([]);
  const drawing = useRef<Point[]>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const publish = (next: Point[][]) => {
    strokesRef.current = next;
    setStrokes(next);
    const useful = next.filter((stroke) => stroke.length > 0);
    onChangeRef.current(useful.length ? JSON.stringify({ strokes: useful }) : null);
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const { locationX, locationY } = e.nativeEvent;
          drawing.current = [{ x: locationX, y: locationY }];
          publish([...strokesRef.current, drawing.current]);
        },
        onPanResponderMove: (e) => {
          const { locationX, locationY } = e.nativeEvent;
          const last = drawing.current[drawing.current.length - 1];
          if (last && Math.abs(last.x - locationX) < 1 && Math.abs(last.y - locationY) < 1) return;
          drawing.current = [...drawing.current, { x: locationX, y: locationY }];
          publish([...strokesRef.current.slice(0, -1), drawing.current]);
        },
        onPanResponderRelease: () => {
          drawing.current = [];
        },
      }),
    []
  );

  return (
    <View style={styles.pad} {...pan.panHandlers}>
      {strokes.length === 0 ? <View style={styles.hintWrap} pointerEvents="none" /> : null}
      {strokes.flat().map((point, index) => (
        <View key={`${index}-${point.x}-${point.y}`} style={[styles.dot, { left: point.x - 2, top: point.y - 2 }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: {
    height: 140,
    borderWidth: 1,
    borderColor: '#d8c8e4',
    borderRadius: 10,
    backgroundColor: '#fff',
    overflow: 'hidden',
    position: 'relative',
  },
  hintWrap: { flex: 1 },
  dot: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2b1f39',
  },
});
