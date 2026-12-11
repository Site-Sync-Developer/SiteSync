import React, { useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import { type SignatureStroke } from '@sitesync/shared';
import { SignatureSketch } from './signatureView';

export function SignaturePad({
  strokes,
  onChange,
  onDrawingChange,
  onSize,
}: {
  strokes: SignatureStroke[];
  onChange: (strokes: SignatureStroke[]) => void;
  onDrawingChange?: (drawing: boolean) => void;
  onSize?: (size: { width: number; height: number }) => void;
}) {
  const [live, setLive] = useState<SignatureStroke | null>(null);
  const strokesRef = useRef(strokes);
  const onChangeRef = useRef(onChange);
  const onDrawingRef = useRef(onDrawingChange);
  const current = useRef<SignatureStroke>([]);
  strokesRef.current = strokes;
  onChangeRef.current = onChange;
  onDrawingRef.current = onDrawingChange;

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (event) => {
        onDrawingRef.current?.(true);
        const point = { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY };
        current.current = [point];
        setLive([point]);
      },
      onPanResponderMove: (event) => {
        const next = [
          ...current.current,
          { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY },
        ];
        current.current = next;
        setLive(next);
      },
      onPanResponderRelease: () => {
        const done = current.current;
        current.current = [];
        setLive(null);
        onDrawingRef.current?.(false);
        if (done.length > 0) onChangeRef.current([...strokesRef.current, done]);
      },
      onPanResponderTerminate: () => {
        current.current = [];
        setLive(null);
        onDrawingRef.current?.(false);
      },
    })
  ).current;

  const shown = live ? [...strokes, live] : strokes;

  return (
    <View
      style={styles.pad}
      {...responder.panHandlers}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width > 0 && height > 0) onSize?.({ width, height });
      }}
    >
      {shown.length === 0 ? <Text style={styles.hint}>Sign here with a finger</Text> : null}
      <SignatureSketch strokes={shown} style={StyleSheet.absoluteFill} />
    </View>
  );
}

const styles = StyleSheet.create({
  pad: {
    height: 160,
    borderWidth: 1,
    borderColor: '#4a026f',
    borderRadius: 8,
    backgroundColor: '#fff',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  hint: { textAlign: 'center', color: '#897c98', fontSize: 13 },
});
