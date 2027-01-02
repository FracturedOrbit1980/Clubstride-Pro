import React from 'react';
import Svg, { Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

const BODY = 'M22 10 C24 16 40 16 42 10 L50 8 L60 16 L56 28 L50 25 L50 58 C50 62 14 62 14 58 L14 25 L8 28 L4 16 L14 8 Z';
const COLLAR = 'M24 10 C27 18 37 18 40 10';
const LEFT_CUFF = 'M6 18 L12 22';
const RIGHT_CUFF = 'M58 18 L52 22';

export const KitShirt: React.FC<{
  primary: string;
  secondary: string;
  number: string;
  numberColor?: string;
  empty?: boolean;
  size?: number;
}> = ({ primary, secondary, number, numberColor = '#FFFFFF', empty = false, size = 48 }) => (
  <Svg width={size} height={size * 1.12} viewBox="0 0 64 72">
    <Defs>
      <LinearGradient id={`shirt-${primary}-${empty ? 'e' : 'f'}`} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={empty ? '#FFFFFF' : primary} stopOpacity={empty ? 0.15 : 1} />
        <Stop offset="1" stopColor={empty ? '#FFFFFF' : primary} stopOpacity={empty ? 0.05 : 0.82} />
      </LinearGradient>
    </Defs>
    <Path d={BODY} fill={`url(#shirt-${primary}-${empty ? 'e' : 'f'})`} stroke={empty ? 'rgba(255,255,255,0.75)' : secondary} strokeWidth="1.6" {...(empty ? { strokeDasharray: '3 2' } : {})} />
    <Path d={COLLAR} fill="none" stroke={empty ? 'rgba(255,255,255,0.8)' : secondary} strokeWidth="2.2" />
    <Path d={LEFT_CUFF} stroke={empty ? 'rgba(255,255,255,0.8)' : secondary} strokeWidth="2" />
    <Path d={RIGHT_CUFF} stroke={empty ? 'rgba(255,255,255,0.8)' : secondary} strokeWidth="2" />
    <SvgText x="32" y="42" fill={empty ? '#FFFFFF' : numberColor} fontSize="16" fontWeight="800" textAnchor="middle">{empty ? '+' : number}</SvgText>
  </Svg>
);
