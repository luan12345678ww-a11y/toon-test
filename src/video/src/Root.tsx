import React from "react";
import { Composition, type CalculateMetadataFunction } from "remotion";
import { DisasterDoc } from "./disaster/DisasterDoc";
import preparedEpisode from "./disaster/episode_prepared.json";
import type { DisasterDocProps, DisasterEpisode } from "./disaster/types";

const defaultDisaster = preparedEpisode as unknown as DisasterEpisode;

const calcDisasterMetadata: CalculateMetadataFunction<DisasterDocProps> = ({ props }) => {
  const ep = props.episode ?? defaultDisaster;
  const fps = ep.fps || 24;
  const width = ep.width || 1280;
  const height = ep.height || 720;
  const durSec =
    typeof props.chapterIndex === "number" && ep.chapters[props.chapterIndex]
      ? ep.chapters[props.chapterIndex].total_dur
      : ep.total_dur;

  return {
    fps,
    width,
    height,
    durationInFrames: Math.max(24, Math.round(durSec * fps)),
  };
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="DisasterDoc"
      component={DisasterDoc}
      durationInFrames={Math.max(24, Math.round(defaultDisaster.total_dur * (defaultDisaster.fps || 24)))}
      fps={defaultDisaster.fps || 24}
      width={defaultDisaster.width || 1280}
      height={defaultDisaster.height || 720}
      defaultProps={{ episode: defaultDisaster }}
      calculateMetadata={calcDisasterMetadata}
    />
  );
};
