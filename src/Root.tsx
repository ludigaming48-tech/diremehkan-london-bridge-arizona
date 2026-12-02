import React from 'react';
import {Composition} from 'remotion';
import {BridgeShort as LondonBridgeShort} from './videos/london-bridge-arizona/Bridge';

// Template serial "Yang Diremehkan, Ternyata…" — SATU komposisi per repo.
// new-video.sh mengganti id komposisi + path video di atas -> <CompId> / ./videos/<slug>,
// dan durationInFrames -> TOTAL dari src/videos/<slug>/story.ts.
// (Repo kanonik Kentang v3 juga mendaftarkan EIFFEL + BridgeShort; keduanya
// TIDAK ikut ke template — tiap repo video hanya berisi videonya sendiri.)
export const RemotionRoot: React.FC = () => {
	return (
		<>
			<Composition
				id="LondonBridgeShort"
				component={LondonBridgeShort}
				durationInFrames={1952}
				fps={30}
				width={1080}
				height={1920}
			/>
		</>
	);
};
