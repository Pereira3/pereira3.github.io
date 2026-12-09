// The "Skelfies" slideshow on the Home page, shown in the profile picture's circle
// while "Tó" is open. Each picture is a square JPEG in src/assets/skelfies,
// cropped so the skeleton sits inside the circle. They show in this order, after the
// profile picture, then start over.
import couchLying from "@/assets/skelfies/couch-lying.jpg";
import shower from "@/assets/skelfies/shower.jpg";
import couchRemote from "@/assets/skelfies/couch-remote.jpg";
import bed from "@/assets/skelfies/bed.jpg";
import tuckedIn from "@/assets/skelfies/tucked-in.jpg";
import gaming from "@/assets/skelfies/gaming.jpg";
import studying from "@/assets/skelfies/studying.jpg";

export type Skelfie = {
	src: string;
	alt: string; // what the picture shows, read out by screen readers
};

export const skelfies: Skelfie[] = [
	{
		src: couchLying,
		alt: "A skeleton lying across a dark couch, next to two cushions",
	},
	{
		src: shower,
		alt: "A skeleton sitting in the corner of a dark shower",
	},
	{
		src: couchRemote,
		alt: "A skeleton relaxing on a couch, with the TV remote by its hand",
	},
	{
		src: bed,
		alt: "A skeleton lounging in bed against a pillow",
	},
	{
		src: tuckedIn,
		alt: "A skeleton tucked into bed under a quilt, smiling",
	},
	{
		src: gaming,
		alt: "A skeleton in a green headset, playing a game on a laptop",
	},
	{
		src: studying,
		alt: "A skeleton at a desk, holding a pen over a notebook, beside a calculator",
	},
];
