import { useEffect, useRef, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import image01 from "@/assets/image01.jpg";
import image02 from "@/assets/image02.jpg";
import image03 from "@/assets/image03.jpg";
import image04 from "@/assets/image04.jpg";
import image05 from "@/assets/image05.jpg";
import image06 from "@/assets/image06.jpg";
import image07 from "@/assets/image07.jpg";
import image08 from "@/assets/image08.jpg";
import image09 from "@/assets/image09.jpg";
import ikareyeLogo from "@/assets/ikareye-logo.svg";

const SLIDES = [
  { image: image01, text: "CLICK TO CHANGE" },
  { image: image02, text: "IMAGINE" },
  { image: image03, text: "AN ONLINE EXPERIENCE" },
  { image: image04, text: "THAT RE-ENGAGES THE DISAFFECTED" },
  { image: image05, text: "A JOURNEY, DRIVEN BY BREATH" },
  { image: image06, text: "SEEN THROUGH THE EYES OF ANIMALS" },
  { image: image07, text: "A DESTROYED WORLD" },
  { image: image08, text: "BROUGHT BACK TO LIFE" },
  { image: image09, text: "BY WORKING TOGETHER" },
  { image: null, text: "WELCOME TO" },
];

const TRANSITION_DURATION = 900;

// Vertex shader
const vertexShaderSource = `
  attribute vec2 a_position;
  attribute vec2 a_texCoord;
  varying vec2 v_texCoord;
  
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
    v_texCoord = a_texCoord;
  }
`;

// Fragment shader with swirl effect
const fragmentShaderSource = `
  precision mediump float;
  
  uniform sampler2D u_textureA;
  uniform sampler2D u_textureB;
  uniform float u_progress;
  uniform vec2 u_resolution;
  
  varying vec2 v_texCoord;
  
  const float PI = 3.14159265359;
  const float TWIST_STRENGTH = 3.0;
  const float BLUR_SAMPLES = 8.0;
  
  vec4 blur(sampler2D tex, vec2 uv, float amount) {
    vec4 color = vec4(0.0);
    float total = 0.0;
    
    for (float x = -2.0; x <= 2.0; x += 1.0) {
      for (float y = -2.0; y <= 2.0; y += 1.0) {
        vec2 offset = vec2(x, y) * amount * 0.002;
        color += texture2D(tex, uv + offset);
        total += 1.0;
      }
    }
    
    return color / total;
  }
  
  void main() {
    vec2 center = vec2(0.5, 0.5);
    vec2 toCenter = v_texCoord - center;
    float dist = length(toCenter);
    float angle = atan(toCenter.y, toCenter.x);
    
    // Calculate mask radius
    float maxDist = length(vec2(0.5, 0.5));
    float maskRadius = u_progress * maxDist * 1.5;
    
    if (dist < maskRadius) {
      // Inside the mask - show textureB with swirl
      float swirl = (1.0 - dist / maxDist) * TWIST_STRENGTH * (1.0 - u_progress);
      float newAngle = angle + swirl;
      vec2 swirlUV = center + vec2(cos(newAngle), sin(newAngle)) * dist;
      gl_FragColor = texture2D(u_textureB, swirlUV);
    } else {
      // Outside the mask - show textureA with blur and darken
      float blurAmount = u_progress * 10.0;
      vec4 color = blur(u_textureA, v_texCoord, blurAmount);
      float darken = 1.0 - (u_progress * 0.15);
      gl_FragColor = color * darken;
    }
  }
`;

export const SlideShow = () => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [imagesLoaded, setImagesLoaded] = useState(false);
  const [showRestart, setShowRestart] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [textVisible, setTextVisible] = useState(true);
  const [glFrameStarted, setGlFrameStarted] = useState(false);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<WebGLRenderingContext | null>(null);
  const programRef = useRef<WebGLProgram | null>(null);
  const texturesRef = useRef<Map<string, WebGLTexture>>(new Map());
  const animationFrameRef = useRef<number>();
  const transitionStartRef = useRef<number>();
  const fromSlideRef = useRef<number | null>(null);
  const toSlideRef = useRef<number | null>(null);

  // Preload images
  useEffect(() => {
    const loadImages = async () => {
      const promises = [image01, image02, image03, image04, image05, image06, image07, image08, image09].map(
        (src) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = resolve;
            img.onerror = reject;
            img.src = src;
          })
      );
      
      try {
        await Promise.all(promises);
        setImagesLoaded(true);
      } catch (error) {
        console.error("Failed to load images:", error);
      }
    };

    loadImages();

    // Check localStorage for reduce motion preference
    const storedPreference = localStorage.getItem("reduceMotion");
    if (storedPreference === "true") {
      setReduceMotion(true);
    }
  }, []);

  // Initialize WebGL
  useEffect(() => {
    if (!canvasRef.current || !imagesLoaded || reduceMotion) return;

    const canvas = canvasRef.current;
    const gl = canvas.getContext("webgl", { alpha: false });
    
    if (!gl) {
      console.warn("WebGL not supported, falling back to CSS transitions");
      return;
    }

    glRef.current = gl;

    // Compile shaders
    const vertexShader = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vertexShader, vertexShaderSource);
    gl.compileShader(vertexShader);

    const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(fragmentShader, fragmentShaderSource);
    gl.compileShader(fragmentShader);

    // Create program
    const program = gl.createProgram()!;
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.useProgram(program);
    programRef.current = program;

    // Set up geometry
    const positions = new Float32Array([
      -1, -1, 1, -1, -1, 1,
      -1, 1, 1, -1, 1, 1,
    ]);
    
    const texCoords = new Float32Array([
      0, 1, 1, 1, 0, 0,
      0, 0, 1, 1, 1, 0,
    ]);

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

    const positionLocation = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    const texCoordBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW);

    const texCoordLocation = gl.getAttribLocation(program, "a_texCoord");
    gl.enableVertexAttribArray(texCoordLocation);
    gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 0, 0);

    // Load textures
    const loadTexture = (src: string): Promise<WebGLTexture> => {
      return new Promise((resolve) => {
        const texture = gl.createTexture()!;
        const image = new Image();
        
        image.onload = () => {
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          resolve(texture);
        };
        
        image.src = src;
      });
    };

    Promise.all([
      loadTexture(image01),
      loadTexture(image02),
      loadTexture(image03),
      loadTexture(image04),
      loadTexture(image05),
      loadTexture(image06),
      loadTexture(image07),
      loadTexture(image08),
      loadTexture(image09),
    ]).then(([tex1, tex2, tex3, tex4, tex5, tex6, tex7, tex8, tex9]) => {
      texturesRef.current.set(image01, tex1);
      texturesRef.current.set(image02, tex2);
      texturesRef.current.set(image03, tex3);
      texturesRef.current.set(image04, tex4);
      texturesRef.current.set(image05, tex5);
      texturesRef.current.set(image06, tex6);
      texturesRef.current.set(image07, tex7);
      texturesRef.current.set(image08, tex8);
      texturesRef.current.set(image09, tex9);
    });

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [imagesLoaded, reduceMotion]);

  // Handle canvas resize
  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
        
        if (glRef.current) {
          glRef.current.viewport(0, 0, window.innerWidth, window.innerHeight);
        }
      }
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const renderFrame = useCallback((timestamp: number) => {
    if (!glRef.current || !programRef.current || !transitionStartRef.current) return;

    const gl = glRef.current;
    const program = programRef.current;
    const elapsed = timestamp - transitionStartRef.current;
    const progress = Math.min(elapsed / TRANSITION_DURATION, 1);

    // Easing function: cubic-bezier(0.2, 0.0, 0.0, 1)
    const easeProgress = 1 - Math.pow(1 - progress, 3);

    const fromIndex = fromSlideRef.current ?? currentSlide;
    const toIndex = toSlideRef.current ?? Math.min(currentSlide + 1, SLIDES.length - 1);

    const currentImage = SLIDES[fromIndex].image;
    const nextImage = SLIDES[toIndex].image;

    if (!currentImage || !nextImage) {
      if (progress >= 1) {
        setIsTransitioning(false);
        setTextVisible(true);
        setGlFrameStarted(false);
        if (toSlideRef.current != null) {
          setCurrentSlide(toIndex);
        }
        fromSlideRef.current = null;
        toSlideRef.current = null;
      } else {
        animationFrameRef.current = requestAnimationFrame(renderFrame);
      }
      return;
    }

    const textureA = texturesRef.current.get(currentImage);
    const textureB = texturesRef.current.get(nextImage);
    if (!textureA || !textureB) return;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textureA);
    gl.uniform1i(gl.getUniformLocation(program, "u_textureA"), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textureB);
    gl.uniform1i(gl.getUniformLocation(program, "u_textureB"), 1);

    gl.uniform1f(gl.getUniformLocation(program, "u_progress"), easeProgress);
    gl.uniform2f(
      gl.getUniformLocation(program, "u_resolution"),
      window.innerWidth,
      window.innerHeight
    );

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    if (!glFrameStarted) {
      setGlFrameStarted(true);
    }

    if (progress < 1) {
      animationFrameRef.current = requestAnimationFrame(renderFrame);
    } else {
      setIsTransitioning(false);
      setGlFrameStarted(false);
      setTextVisible(true);
      const toIndex = toSlideRef.current ?? Math.min(currentSlide + 1, SLIDES.length - 1);
      setCurrentSlide(toIndex);
      fromSlideRef.current = null;
      toSlideRef.current = null;
    }
  }, [currentSlide]);

  const startTransition = useCallback((direction: "next" | "prev") => {
    if (isTransitioning) return;

    const newSlide = direction === "next" 
      ? Math.min(currentSlide + 1, SLIDES.length - 1)
      : Math.max(currentSlide - 1, 0);

    if (newSlide === currentSlide) return;

    // Hard cut to final slide (no transition)
    if (newSlide === SLIDES.length - 1) {
      setCurrentSlide(newSlide);
      setTextVisible(true);
      return;
    }

    setIsTransitioning(true);
    setTextVisible(false);

    if (reduceMotion || !glRef.current) {
      // Fallback: simple fade
      setTimeout(() => {
        setCurrentSlide(newSlide);
        setIsTransitioning(false);
        setTextVisible(true);
      }, 400);
    } else {
      // WebGL transition
      setGlFrameStarted(false);
      fromSlideRef.current = currentSlide;
      toSlideRef.current = newSlide;
      transitionStartRef.current = performance.now();
      animationFrameRef.current = requestAnimationFrame(renderFrame);
    }
  }, [currentSlide, isTransitioning, reduceMotion, renderFrame]);

  const handleClick = useCallback(() => {
    if (currentSlide < SLIDES.length - 1) {
      startTransition("next");
    }
  }, [currentSlide, startTransition]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "ArrowRight") {
        e.preventDefault();
        startTransition("next");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        startTransition("prev");
      }
    },
    [startTransition]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  // Show restart button on final slide
  useEffect(() => {
    if (currentSlide === SLIDES.length - 1) {
      const timer = setTimeout(() => setShowRestart(true), 1500);
      return () => clearTimeout(timer);
    } else {
      setShowRestart(false);
    }
  }, [currentSlide]);

  const handleRestart = () => {
    // Clear any pending animations
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = undefined;
    }
    
    // Reset all state
    transitionStartRef.current = undefined;
    fromSlideRef.current = null;
    toSlideRef.current = null;
    setIsTransitioning(false);
    setTextVisible(true);
    setGlFrameStarted(false);
    setCurrentSlide(0);
    setShowRestart(false);
  };

  const toggleReduceMotion = () => {
    const newValue = !reduceMotion;
    setReduceMotion(newValue);
    localStorage.setItem("reduceMotion", String(newValue));
  };

  if (!imagesLoaded) {
    return (
      <div className="fixed inset-0 bg-background flex items-center justify-center">
        <p className="text-foreground text-2xl">Loading…</p>
      </div>
    );
  }

  const currentSlideData = SLIDES[currentSlide];
  const isLastSlide = currentSlide === SLIDES.length - 1;

  return (
    <div 
      className={`fixed inset-0 overflow-hidden ${currentSlide < SLIDES.length - 1 ? 'cursor-pointer' : ''}`}
      onClick={handleClick}
      role="button"
      tabIndex={0}
      aria-label={`Slide ${currentSlide + 1} of ${SLIDES.length}`}
    >
      {/* Canvas for WebGL transitions */}
      {!reduceMotion && !isLastSlide && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          style={{ 
            display: isTransitioning && currentSlideData.image ? 'block' : 'none',
            zIndex: isTransitioning ? (glFrameStarted ? 20 : -1) : -1
          }}
        />
      )}

      {/* Current slide background */}
      <div 
        className={`absolute inset-0 bg-cover bg-center transition-opacity duration-300 ${
          isTransitioning && !reduceMotion && glFrameStarted ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          backgroundImage: currentSlideData.image ? `url(${currentSlideData.image})` : 'none',
          backgroundColor: isLastSlide ? '#000' : 'transparent',
          zIndex: 10
        }}
      />

      {/* Final slide with logo */}
      {isLastSlide ? (
        <div 
          className={`absolute inset-0 flex flex-col items-center justify-center gap-8 px-[5vw] transition-opacity duration-250 ${
            textVisible ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ zIndex: 30 }}
          aria-live="polite"
          aria-atomic="true"
        >
          <p 
            className="text-foreground font-jost font-bold text-2xl md:text-xl"
            style={{
              textShadow: 'var(--slide-text-shadow)',
            }}
          >
            {currentSlideData.text}
          </p>
          <img 
            src={ikareyeLogo} 
            alt="Ikareye Logo" 
            className="w-full max-w-md h-auto mt-4 cursor-pointer hover:opacity-80 transition-opacity"
            onClick={(e) => {
              e.stopPropagation();
              handleRestart();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                handleRestart();
              }
            }}
          />
        </div>
      ) : (
        /* Text overlay for other slides */
        <div 
          className={`absolute inset-x-0 bottom-0 pb-[6vh] px-[5vw] text-center transition-opacity duration-250 ${
            textVisible ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ zIndex: 30 }}
          aria-live="polite"
          aria-atomic="true"
        >
          <p 
            className="text-foreground font-jost font-bold text-2xl md:text-xl"
            style={{
              textShadow: 'var(--slide-text-shadow)',
            }}
          >
            {currentSlideData.text}
          </p>
        </div>
      )}


    </div>
  );
};
