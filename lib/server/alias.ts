import { randomInt } from "node:crypto";

const FIRST = `Amber Bold Brave Breezy Bright Calm Cheerful Clever Cosmic Curious Daring Eager Electric Friendly Gentle Golden
Happy Helpful Honest Humble Jolly Kind Lively Lucky Lunar Mellow Merry Mighty Misty Nimble Noble Patient Peaceful Polite Proud
Quick Quiet Rapid Royal Scarlet Shiny Silver Snowy Solar Sparkly Speedy Steady Stellar Sunny Swift Teal Thoughtful Tidy Violet
Vivid Warm Wise Witty Zesty`.split(/\s+/);
const SECOND = `Badger Bison Bluebird Bobcat Caribou Cheetah Chickadee Condor Corgi Cricket Crane Dolphin Dragonfly Eagle Elk
Falcon Ferret Finch Firefly Fox Gazelle Gecko Giraffe Hawk Hedgehog Heron Hummingbird Ibex Iguana Jaguar Kestrel Kingfisher
Koala Lemur Leopard Llama Lynx Manatee Marmot Meadowlark Meerkat Moose Narwhal Ocelot Octopus Osprey Otter Owl Panda Panther
Pelican Penguin Puffin Quail Rabbit Raccoon Raven Robin Salmon Seahorse Sparrow Starling Stingray Swallow Tiger Toucan Turtle
Walrus Wolverine Wombat Wren Yak Zebra`.split(/\s+/);

/** A friendly handle such as "Cosmic Otter". After a few clashes it adds a number. */
export function randomAlias(attempt: number): string {
  const alias = `${FIRST[randomInt(FIRST.length)]} ${SECOND[randomInt(SECOND.length)]}`;
  return attempt < 5 ? alias : `${alias} ${randomInt(2, 100)}`;
}
