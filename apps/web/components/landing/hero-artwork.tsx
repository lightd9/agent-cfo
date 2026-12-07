"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./hero-artwork.module.css";

type HeroVideo = {
  /** Transparent WebM loop; omitted entirely when only a still image exists. */
  webm: string;
  /** Optional transparent HEVC alternative for supporting browsers. */
  hevcMp4?: string;
};

type HeroArtworkProps = {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes?: string;
  priority?: boolean;
  className?: string;
  video?: HeroVideo;
};

type PosterProps = Pick<
  HeroArtworkProps,
  "src" | "alt" | "width" | "height" | "sizes" | "priority"
>;

type VideoLayerProps = {
  sources: HeroVideo;
  poster: PosterProps;
  paused: boolean;
  mediaRef: React.RefObject<HTMLVideoElement>;
  onBlocked: () => void;
  onError: () => void;
};

function Poster({
  src,
  alt,
  width,
  height,
  sizes,
  priority,
  hidden = false,
}: PosterProps & { hidden?: boolean }) {
  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      className={hidden ? styles.posterHidden : undefined}
    />
  );
}

/** Mounted only while motion is permitted and the artwork is actually visible. */
function VideoLayer({
  sources,
  poster,
  paused,
  mediaRef,
  onBlocked,
  onError,
}: VideoLayerProps) {
  const [hasFrame, setHasFrame] = useState(false);

  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return;
    let active = true;
    if (paused) {
      media.pause();
    } else {
      media.muted = true;
      void media.play().catch(() => {
        if (active) onBlocked();
      });
    }
    return () => {
      active = false;
    };
  }, [paused, mediaRef, onBlocked]);

  useEffect(() => {
    const media = mediaRef.current;
    return () => {
      if (!media) return;
      media.pause();
      // Release buffered media on offscreen/hidden unmount instead of keeping a
      // detached video decoding. The still image remains in the parent.
      // React Strict Mode replays effects with the same connected node.
      // Only unload a detached element, so replay can still use its sources.
      if (!media.isConnected) {
        media.removeAttribute("src");
        media
          .querySelectorAll("source")
          .forEach((source) => source.removeAttribute("src"));
        media.load();
      }
    };
  }, [mediaRef]);

  return (
    <>
      <Poster {...poster} hidden={hasFrame} />
      <video
        ref={mediaRef}
        className={`${styles.video} ${hasFrame ? styles.hasFrame : ""}`}
        poster={poster.src}
        muted
        loop
        playsInline
        preload="none"
        disablePictureInPicture
        aria-hidden="true"
        tabIndex={-1}
        onPlaying={(event) => {
          if (event.currentTarget.readyState >= 2) setHasFrame(true);
        }}
        onError={onError}
      >
        {sources.hevcMp4 && (
          <source src={sources.hevcMp4} type={'video/mp4; codecs="hvc1"'} />
        )}
        <source src={sources.webm} type="video/webm" />
      </video>
    </>
  );
}

export default function HeroArtwork({
  src,
  alt,
  width,
  height,
  sizes = "(max-width: 800px) 100vw, 60vw",
  priority = true,
  className = "",
  video,
}: HeroArtworkProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLVideoElement>(null);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [pageVisible, setPageVisible] = useState(false);
  const [inViewport, setInViewport] = useState(false);
  const [manuallyPaused, setManuallyPaused] = useState(false);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const sourceKey = `${video?.webm ?? ""}|${video?.hevcMp4 ?? ""}`;
  const failed = failedSource === sourceKey;

  useEffect(() => {
    if (!video?.webm) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setMotionAllowed(!preference.matches);
    const updateVisibility = () =>
      setPageVisible(document.visibilityState === "visible");
    updateMotion();
    updateVisibility();
    preference.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      preference.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, [video?.webm]);

  useEffect(() => {
    if (!video?.webm) return;
    const container = containerRef.current;
    if (!container) return;
    if (!("IntersectionObserver" in window)) {
      setInViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) =>
      setInViewport(entry.isIntersecting),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, [video?.webm]);

  const canMountVideo =
    !!video?.webm && motionAllowed && pageVisible && inViewport && !failed;
  const onBlocked = useRef(() => setManuallyPaused(true)).current;

  function togglePlayback() {
    if (manuallyPaused) {
      setManuallyPaused(false);
      // Try within the user gesture too, so an autoplay rejection is recoverable.
      if (mediaRef.current) void mediaRef.current.play().catch(onBlocked);
    } else {
      mediaRef.current?.pause();
      setManuallyPaused(true);
    }
  }

  return (
    <div
      ref={containerRef}
      className={`${styles.artwork} ${className}`}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {canMountVideo && video ? (
        <VideoLayer
          key={sourceKey}
          sources={video}
          poster={{ src, alt, width, height, sizes, priority }}
          paused={manuallyPaused}
          mediaRef={mediaRef}
          onBlocked={onBlocked}
          onError={() => setFailedSource(sourceKey)}
        />
      ) : (
        <Poster
          src={src}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          priority={priority}
        />
      )}
      {!!video?.webm && motionAllowed && !failed && (
        <button
          className={styles.playbackControl}
          type="button"
          onClick={togglePlayback}
          aria-label={
            manuallyPaused ? "Play hero animation" : "Pause hero animation"
          }
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            fill="currentColor"
          >
            {manuallyPaused ? (
              <path d="m5 3 8 5-8 5V3Z" />
            ) : (
              <path d="M4 3h3v10H4V3Zm5 0h3v10H9V3Z" />
            )}
          </svg>
          {manuallyPaused ? "Play animation" : "Pause animation"}
        </button>
      )}
    </div>
  );
}
