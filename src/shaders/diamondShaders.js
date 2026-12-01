// Original GLSL sources extracted without shader logic changes.
export const diamondVertexShader = `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute float aSize;
      attribute float aAlpha;
      attribute float aPhase;
      attribute float aTwinkleSpeed;
      attribute vec3 aColor;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vTwinkle;

      void main() {
        vColor = aColor;
        vAlpha = aAlpha;

        float wave = sin(uTime * aTwinkleSpeed + aPhase);
        float sparkle = pow(max(0.0, wave), 8.0) * 0.7;
        vTwinkle = 0.58 + 0.42 * wave + sparkle;

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.0, -mvPosition.z);
        gl_PointSize = aSize * uPixelRatio * (240.0 / dist) * (0.85 + 0.3 * vTwinkle);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;

export const diamondFragmentShader = `
      varying vec3 vColor;
      varying float vAlpha;
      varying float vTwinkle;

      void main() {
        if (vAlpha <= 0.01) discard;
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;

        // 锐利碎钻中心 + 细腻十字星芒 + 极薄通透边缘
        float core = exp(-d * 14.0);
        float crossH = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 5.5);
        float crossV = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 5.5);
        float starburst = (crossH + crossV) * 0.48;
        float rim = exp(-d * 6.0) * 0.16;

        float intensity = (core + starburst + rim) * vTwinkle;
        vec3 finalColor = mix(vColor, vec3(1.0), clamp(core * 0.6, 0.0, 1.0));
        float alpha = clamp(intensity * vAlpha, 0.0, 0.95);

        gl_FragColor = vec4(finalColor, alpha);
      }
    `;
