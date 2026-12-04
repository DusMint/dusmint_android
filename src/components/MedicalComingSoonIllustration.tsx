import React from 'react';
import { View } from 'react-native';
import Svg, { Rect, Circle, Path, Ellipse } from 'react-native-svg';
import { CategoryComingSoonColors } from '../ui/theme/instamartTheme';

interface Props {
  width?: number;
  height?: number;
}

/**
 * Decorative vector illustration matching assets/medical_coming_soon.svg.
 * Hidden from screen readers because the headline + subline convey the full meaning.
 */
export const MedicalComingSoonIllustration: React.FC<Props> = ({
  width = 340,
  height = 300,
}) => {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Svg width={width} height={height} viewBox="0 0 340 300" fill="none">
        {/* Background minimalist city skyline */}
        <Rect x="40" y="138" width="44" height="114" rx="4" fill={CategoryComingSoonColors.skylineSoft} />
        <Rect x="92" y="160" width="38" height="92" rx="4" fill={CategoryComingSoonColors.skylineLight} />
        <Rect x="148" y="88" width="44" height="164" rx="4" fill={CategoryComingSoonColors.skylineLight} />
        <Rect x="198" y="106" width="36" height="146" rx="4" fill={CategoryComingSoonColors.skylineSoft} />
        <Rect x="244" y="64" width="42" height="188" rx="4" fill={CategoryComingSoonColors.skylineSoft} />

        {/* Subtle foreground skyline highlights */}
        <Rect x="160" y="104" width="20" height="14" rx="2" fill="#FFFFFF" opacity={0.65} />
        <Rect x="254" y="80" width="22" height="14" rx="2" fill="#FFFFFF" opacity={0.65} />

        {/* Faint circular map-pin outline behind rear box */}
        <Circle
          cx="114"
          cy="108"
          r="46"
          stroke={CategoryComingSoonColors.mapPin}
          strokeWidth={4.5}
          opacity={0.72}
        />
        <Path
          d="M114 82C102.954 82 94 90.954 94 102C94 117.5 114 136 114 136C114 136 134 117.5 134 102C134 90.954 125.046 82 114 82Z"
          fill={CategoryComingSoonColors.mapPin}
          opacity={0.72}
        />
        <Circle cx="114" cy="102" r="7.5" fill="#FFFFFF" opacity={0.9} />

        {/* Soft ground shadow */}
        <Ellipse cx="176" cy="256" rx="108" ry="11" fill={CategoryComingSoonColors.skylineSoft} />

        {/* Scooter rear mudguard and body */}
        <Path
          d="M72 204C78 184 96 176 118 176H160L178 192H208L216 140C217 132 223 128 231 128H238C241 128 243 130 242 134L235 204C234 218 225 228 210 228H146C140 228 134 224 130 218H82C74 218 70 211 72 204Z"
          fill={CategoryComingSoonColors.scooter}
        />
        <Path
          d="M150 218H206L212 206H156L150 218Z"
          fill={CategoryComingSoonColors.darkTeal}
          opacity={0.35}
        />

        {/* Scooter front fork */}
        <Path
          d="M226 176L248 220"
          stroke={CategoryComingSoonColors.greenAccent}
          strokeWidth={11}
          strokeLinecap="round"
        />

        {/* Scooter seat */}
        <Path
          d="M134 176C134 168 141 163 150 163H188C194 163 198 167 198 173V178H134V176Z"
          fill={CategoryComingSoonColors.seat}
        />

        {/* Headlight */}
        <Circle cx="242" cy="146" r="8.5" fill={CategoryComingSoonColors.headlight} />
        <Circle cx="240" cy="146" r="5" fill="#FFF4BD" opacity={0.65} />

        {/* Rear medical delivery box */}
        <Rect x="65" y="114" width="76" height="60" rx="12" fill={CategoryComingSoonColors.boxBody} />
        <Path
          d="M65 126C65 119.373 70.373 114 77 114H129C135.627 114 141 119.373 141 126V132H65V126Z"
          fill={CategoryComingSoonColors.boxLid}
        />
        <Rect x="99" y="139" width="8" height="24" rx="2" fill="#FFFFFF" />
        <Rect x="91" y="147" width="24" height="8" rx="2" fill="#FFFFFF" />

        {/* Rider leg */}
        <Path
          d="M174 170L206 184L194 216"
          stroke={CategoryComingSoonColors.darkTeal}
          strokeWidth={14}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M192 216L205 220"
          stroke={CategoryComingSoonColors.text}
          strokeWidth={7}
          strokeLinecap="round"
        />

        {/* Rider jacket torso */}
        <Path
          d="M161 106C163 97 171 92 180 93L190 95C197 97 202 103 203 111L206 164H151L161 106Z"
          fill={CategoryComingSoonColors.jacket}
        />
        <Rect x="176" y="121" width="5.5" height="16" rx="1.5" fill="#FFFFFF" />
        <Rect x="170.75" y="126.25" width="16" height="5.5" rx="1.5" fill="#FFFFFF" />

        {/* Rider arm & handlebar */}
        <Path
          d="M188 106L234 134"
          stroke={CategoryComingSoonColors.scooter}
          strokeWidth={11.5}
          strokeLinecap="round"
        />
        <Circle cx="236" cy="135" r="5" fill={CategoryComingSoonColors.wheel} />

        {/* Rider head & dark-teal helmet */}
        <Circle cx="182" cy="74" r="14" fill="#D59B72" />
        <Path
          d="M165 73C165 61.954 173.954 53 185 53C195 53 202 60 202 70H165V73Z"
          fill={CategoryComingSoonColors.darkTeal}
        />
        <Path d="M188 70H207" stroke={CategoryComingSoonColors.seat} strokeWidth={4} strokeLinecap="round" />
        <Path d="M178 82C182 87 191 87 195 81" stroke={CategoryComingSoonColors.seat} strokeWidth={2} strokeLinecap="round" />

        {/* Wheels */}
        <Circle cx="104" cy="226" r="24" fill={CategoryComingSoonColors.wheel} />
        <Circle cx="104" cy="226" r="10.5" fill={CategoryComingSoonColors.wheelHub} />
        <Circle cx="104" cy="226" r="4" fill="#FFFFFF" />

        <Circle cx="250" cy="226" r="24" fill={CategoryComingSoonColors.wheel} />
        <Circle cx="250" cy="226" r="10.5" fill={CategoryComingSoonColors.wheelHub} />
        <Circle cx="250" cy="226" r="4" fill="#FFFFFF" />
      </Svg>
    </View>
  );
};
