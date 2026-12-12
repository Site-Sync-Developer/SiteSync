import type { TrainingTopic } from './types';

export const siteSafety: TrainingTopic = {
  id: 'site-safety',
  title: 'Site Safety, Safety Signs, Welfare & First Aid',
  summary:
    'The induction, the signs, the pedestrian routes, and the welfare cabin are part of the job. Know what the colours mean, and do not treat a missing toilet or an unsigned shortcut as normal.',
  notes: [
    'Do not start on a site until you have been inducted. That is where you learn the traffic routes, the assembly point, the first aider, and the rules for this job.',
    'A red ring is a prohibition. A blue circle is mandatory. A yellow triangle is a warning. A green rectangle is a safe condition, such as a first-aid point, an escape route, or the assembly point.',
    'CDM 2015 requires suitable welfare: toilets, somewhere to wash, drinking water, and a place to rest and eat. On longer jobs you also need somewhere to dry clothing. Report it if it is missing.',
    'Know who the first aider is and where the box is. Do not move someone who may have a spinal injury unless they are in immediate danger. Wear gloves before you touch blood.',
    'Use the signed pedestrian route. A shortcut behind reversing plant is how people are killed.',
    'If you can make a trailing lead or a nail-studded board safe without putting yourself at risk, do it, and still tell the supervisor.',
  ],
  flashcards: [
    {
      front: 'What does a blue circle sign mean?',
      back: 'You must do what it shows, such as wear safety boots or hearing protection.',
    },
    {
      front: 'What does a yellow triangle mean?',
      back: 'Warning. There is a hazard ahead.',
    },
    {
      front: 'What does a green rectangle mean?',
      back: 'A safe condition: escape, first aid, or the assembly point.',
    },
    {
      front: 'What does a red ring mean?',
      back: 'Prohibition. Do not do what the sign shows.',
    },
  ],
  questions: [
    {
      id: 'site-1',
      prompt: 'A sign at the gate is a white boot on a blue circle. What does it mean?',
      options: [
        'Safety boots are forbidden beyond this point',
        'You must wear safety boots from here',
        'Warning: the ground is slippery',
        'First aid for foot injuries is this way',
      ],
      correctIndex: 1,
      explanation:
        'A blue circle is a mandatory sign. It tells you what you must do. A red ring would prohibit it, a yellow triangle would warn you, and green would mark a safe condition such as first aid.',
    },
    {
      id: 'site-2',
      prompt: 'You have not had this site’s induction and the gateman waves you straight to the work area. What should you do?',
      options: [
        'Start, so you are not marked late',
        'Stop and get inducted before you go any further',
        'Ask a passer-by and treat that chat as the induction',
        'Sign the book at the end of the day',
      ],
      correctIndex: 1,
      explanation:
        'The induction tells you the routes, the assembly point, and the hazards of this site. Starting without it puts you and other people at risk. Get it done first.',
    },
    {
      id: 'site-3',
      prompt: 'The welfare cabin has had no running water for a week and the toilet is locked. What is the position?',
      options: [
        'Welfare is optional on refurbishment jobs',
        'Toilets and washing facilities are required. Report it and do not treat it as normal',
        'Bring a bucket and say nothing',
        'Only the principal contractor’s own staff may use the toilets',
      ],
      correctIndex: 1,
      explanation:
        'CDM requires suitable welfare, including toilets, washing, drinking water, and a place to rest. A locked toilet and nowhere to wash is not acceptable. Report it so it is put right.',
    },
    {
      id: 'site-4',
      prompt: 'You find a workmate unconscious at the foot of a short stair. What do you do first?',
      options: [
        'Drag them by the shoulders into the cabin',
        'Check you are safe, get the first aider and emergency help, and do not move them unless they are in immediate danger',
        'Pour water on their face',
        'Sit them on a chair and go back to work',
      ],
      correctIndex: 1,
      explanation:
        'Moving someone with a possible head or spinal injury can make it worse. Make sure the scene is safe, get the first aider, and call an ambulance if they are unconscious. Stay with them.',
    },
    {
      id: 'site-5',
      prompt: 'A yellow triangle shows a person slipping. What is it telling you?',
      options: [
        'You must wear a harness',
        'Slippery surface. Take care',
        'No entry',
        'The assembly point is here',
      ],
      correctIndex: 1,
      explanation:
        'Yellow triangles warn of a hazard. This one warns of a slip risk. It is not an order to wear a harness, and it is not a prohibition or a safe-condition sign.',
    },
    {
      id: 'site-6',
      prompt: 'The signed pedestrian route is the long way round. A shortcut passes behind parked dumpers. What do you do?',
      options: [
        'Take the shortcut if the engines are off',
        'Use the signed pedestrian route',
        'Run the shortcut so you are there for less time',
        'Walk it with your hood up',
      ],
      correctIndex: 1,
      explanation:
        'Reversing plant and blind spots kill people on sites. The signed route keeps you out of that zone. Do not invent a shortcut behind vehicles.',
    },
    {
      id: 'site-7',
      prompt: 'You are helping a colleague with a bleeding cut until the first aider arrives. What protection do you use?',
      options: [
        'Bare hands, then wipe them on a rag',
        'Disposable gloves from the first-aid kit, and wash afterwards',
        'A dust mask only',
        'Nothing, if you know the person',
      ],
      correctIndex: 1,
      explanation:
        'Blood can carry infection. The gloves in the first-aid kit are there for this. Wash your hands afterwards. Do not wipe them on a rag that goes back into a tool bag.',
    },
    {
      id: 'site-8',
      prompt: 'A lead trails across a stair and a board with nails sticking up is on the landing. What should you do?',
      options: [
        'Step over them. They are not your tools',
        'Make them safe if you can do it safely, and tell the supervisor',
        'Kick the board down the stair',
        'Drop a coat over the nails',
      ],
      correctIndex: 1,
      explanation:
        'Housekeeping injuries are common. Move the lead and deal with the nails if you can do it without putting yourself at risk, and still report it. Do not kick waste down onto someone else.',
    },
  ],
};

export const excavations: TrainingTopic = {
  id: 'excavations',
  title: 'Excavations, Confined Spaces & Underground Services',
  summary:
    'Ground collapses, buried services, and bad air in chambers kill people who thought the job would only take a minute. Scan before you dig, support before you enter, and do not climb into a chamber to be a hero.',
  notes: [
    'Before any excavation, get the service drawings, scan with a cable avoidance tool and signal generator, and hand-dig where services are shown or suspected. Treat every service as live.',
    'Support the sides or batter them back. A competent person inspects the excavation before each shift and after rain, a fall of material, or anything striking the supports.',
    'Keep spoil and plant back from the edge so they cannot fall in or load the side. Barrier the hole. Use a ladder for access. Do not climb the struts.',
    'A trench can collapse without warning, including at depths that look "only waist high". Short duration is not a reason to work in an unsupported excavation.',
    'Pits, tanks, manholes, ducts, and unventilated rooms can be confined spaces. The hazard is often lack of oxygen or a toxic or flammable gas, not just being cramped.',
    'Entry needs a permit, an air test, and a rescue plan. If someone collapses inside, do not climb in after them. You will become the second casualty.',
  ],
  flashcards: [
    {
      front: 'What do you do before you dig?',
      back: 'Get the drawings, scan the ground, and hand-dig where services may be.',
    },
    {
      front: 'The trench looked fine yesterday. Does it need another inspection?',
      back: 'Yes. A competent person inspects it before the shift and after rain or any other change.',
    },
    {
      front: 'Your mate has collapsed in a manhole. Do you climb in?',
      back: 'No. Raise the alarm and use the planned rescue. Unprotected entry often kills the rescuer.',
    },
    {
      front: 'Where does the spoil go?',
      back: 'Well back from the edge, so it cannot fall in or load the side of the excavation.',
    },
  ],
  questions: [
    {
      id: 'ground-1',
      prompt:
        'You are about to excavate a footpath. The drawings are a year old and nobody has scanned the ground. What do you do?',
      options: [
        'Dig carefully with the machine bucket',
        'Do not machine-dig until the area has been scanned and you have hand-dug where services may be',
        'Assume a plastic water pipe is the only risk',
        'Start at the far end, because drawings are usually wrong there',
      ],
      correctIndex: 1,
      explanation:
        'Old drawings miss services. A scan plus hand digging finds what is actually there. A bucket through a live cable can kill. Treat services as live until they are proved otherwise.',
    },
    {
      id: 'ground-2',
      prompt:
        'A trench is chest-deep in sandy ground, with vertical sides and no support. The supervisor says it will only be open for an hour. What do you do?',
      options: [
        'Work quickly, before it rains',
        'Stay out until the sides are supported or battered, however short the job',
        'Stand on the spoil at the edge and watch',
        'Climb down the timber someone leaned against the side',
      ],
      correctIndex: 1,
      explanation:
        'Trenches collapse without much warning, and an hour is long enough. Sandy vertical sides are not safe just because the job is short. Support or batter them, keep spoil and plant back, and use a ladder rather than the supports.',
    },
    {
      id: 'ground-3',
      prompt: 'The cable avoidance tool beeps beside a painted line. What should the excavator driver do?',
      options: [
        'Dig through quickly so the bucket is in contact for less time',
        'Stop mechanical digging and expose whatever is there by hand',
        'Pour water on the ground to improve the signal',
        'Ignore it if the drawing shows no electric cable',
      ],
      correctIndex: 1,
      explanation:
        'A signal means something is there, or a reading that still has to be proved. Hand digging finds it without the bucket striking it. A drawing does not overrule a positive scan.',
    },
    {
      id: 'ground-4',
      prompt: 'You smell gas while hand-digging. What do you do?',
      options: [
        'Keep digging so you can find the leak',
        'Stop, get people away, keep ignition sources out, and report it as an emergency',
        'Cover the hole with a board and go to lunch',
        'Light a rag to burn the gas off',
      ],
      correctIndex: 1,
      explanation:
        'A damaged gas pipe can fill an excavation and ignite. Stop, evacuate, keep ignition away, and get the utility company and the supervisor. Do not carry on digging and do not try to burn it off.',
    },
    {
      id: 'ground-5',
      prompt: 'You need a tool back from a valve chamber. The air has not been tested and there is no rescue plan. What do you do?',
      options: [
        'Hold your breath and nip in',
        'Do not enter. Treat it as a confined space until there is a permit, a gas test, and a rescue plan',
        'Send the smallest person',
        'Drop a fan in and climb down',
      ],
      correctIndex: 1,
      explanation:
        'Chambers can have no oxygen, or a toxic gas, and you cannot see that from the top. Entry needs a competent assessment, a test, and a way to get someone out that does not involve an unprotected second person climbing in.',
    },
    {
      id: 'ground-6',
      prompt: 'Your workmate collapses inside a manhole. What is the right rescue?',
      options: [
        'Climb down and drag them up',
        'Raise the alarm and follow the rescue plan. Do not enter without breathing apparatus and training',
        'Lower a rope and tell them to tie it on',
        'Pour water down to wake them',
      ],
      correctIndex: 1,
      explanation:
        'The air that overcame them will overcome you. Many confined-space deaths include the people who climbed in to help. Call for the planned rescue. Do not become the second casualty.',
    },
    {
      id: 'ground-7',
      prompt: 'Where should spoil from an excavation be placed?',
      options: [
        'On the edge, so it is easy to backfill',
        'Far enough back that it cannot fall in or load the side of the excavation',
        'On the pedestrian route, if it is only there for a day',
        'Against the only ladder',
      ],
      correctIndex: 1,
      explanation:
        'Spoil on the edge loads the ground and can fall on people in the trench. It also blocks the ladder. Keep it back, keep the access clear, and barrier the excavation.',
    },
    {
      id: 'ground-8',
      prompt: 'Heavy rain fell overnight. The trench was inspected yesterday. What should happen before you go in?',
      options: [
        'Yesterday’s inspection still covers today',
        'A competent person inspects it again, because rain can loosen the ground and the supports',
        'You pump it out and inspect it yourself',
        'You start at the flooded end, where the sides look smooth',
      ],
      correctIndex: 1,
      explanation:
        'Inspections are repeated at the start of a shift and after anything that could affect stability, including rain. Do not sign the excavation off yourself if you are not the competent person appointed to do it.',
    },
  ],
};

export const plantAndVehicles: TrainingTopic = {
  id: 'plant-vehicles',
  title: 'Plant, Vehicles & Moving Machinery',
  summary:
    'People on foot and moving plant do not mix. Stay out of the slew and the reversing line, and do not operate a machine you are not authorised to use.',
  notes: [
    'Use the pedestrian route. Make eye contact with the operator and wait until the machine has stopped before you approach. Do not walk through a slew radius or behind a reversing wagon.',
    'Where a banksman is used, there is one banksman and an agreed set of signals. Two people waving gives the driver two different instructions.',
    'A quick hitch must be fully locked on before the bucket is used. Buckets that detach from insecure hitches kill people.',
    'Never stand under a suspended load. Stay outside the crane or telehandler exclusion zone unless you are part of the lift.',
    'Forks, buckets, and pallets are not working platforms. Do not ride on a step or in a skip. Only sit where the machine has a proper seat for you.',
    'Do not operate plant you are not trained and authorised to use. Take the key with you when you leave a machine, and report defects.',
  ],
  flashcards: [
    {
      front: 'How do you approach a working excavator?',
      back: 'Wait until the operator has seen you and stopped. Then approach from where they can see you.',
    },
    {
      front: 'How many people should signal a reversing vehicle?',
      back: 'One. A second set of signals conflicts with the first.',
    },
    {
      front: 'Can you ride on the step of a dumper?',
      back: 'No. Only ride in a seat the machine was built with.',
    },
    {
      front: 'What do you check on a quick hitch?',
      back: 'That the locking pin or latch is fully engaged before the bucket is used.',
    },
  ],
  questions: [
    {
      id: 'plant-1',
      prompt: 'You need a word with an excavator driver who is slewing. How do you approach?',
      options: [
        'Tap the bucket as it passes',
        'Wait until they stop and signal you in, then approach where they can see you',
        'Climb the track from behind',
        'Wave from inside the working radius',
      ],
      correctIndex: 1,
      explanation:
        'The driver cannot watch the bucket and you at the same time. Stay outside the working radius until they have seen you, stopped, and called you forward. Never touch the machine to get attention.',
    },
    {
      id: 'plant-2',
      prompt: 'A tipper is reversing with a banksman, and a second person is also waving. What is wrong?',
      options: [
        'Nothing. More eyes are safer',
        'Only one person should signal. A second set of signals confuses the driver',
        'The banksman should stand directly behind the truck',
        'The truck should reverse faster to get it over with',
      ],
      correctIndex: 1,
      explanation:
        'One marshal gives the signals, from a place where they can see the driver and the hazard, not from the vehicle’s path. Extra waving, and standing behind the truck, is how people are run over.',
    },
    {
      id: 'plant-3',
      prompt: 'The safety pin on a digger’s quick hitch is hanging loose. The driver says they will fit it at lunch. What should happen?',
      options: [
        'Carry on if the bucket feels secure',
        'Stop using that hitch until the locking device is properly engaged',
        'Kick the pin in with a boot',
        'Use it for light buckets only',
      ],
      correctIndex: 1,
      explanation:
        'Buckets detach from insecure quick hitches and crush people. The lock is not optional and it is not a lunchtime job. The machine stops until the hitch is secured and checked.',
    },
    {
      id: 'plant-4',
      prompt: 'You are asked to stand on the forks of a telehandler to touch up a lintel. What do you say?',
      options: [
        'Yes, if the driver lifts slowly',
        'No. Forks are not a working platform. Use a MEWP, a podium, or a scaffold',
        'Yes, if you clip a harness to the mast',
        'Yes, if the load backrest is fitted',
      ],
      correctIndex: 1,
      explanation:
        'Forks, pallets, and buckets are not places to stand. A harness clipped to the mast does not turn them into a safe platform. Use equipment designed to lift people.',
    },
    {
      id: 'plant-5',
      prompt: 'A crane is landing a pallet of blocks. Where do you stand?',
      options: [
        'Under the pallet so you can guide it with your hands',
        'Clear of the load. Inside the zone only if you are the person directing the lift',
        'On the outrigger, because you can see from there',
        'On the pallet, to steady the blocks',
      ],
      correctIndex: 1,
      explanation:
        'Never stand under a suspended load. The people controlling the lift stay where the plan puts them. Everyone else stays outside the exclusion zone. Blocks fall off pallets.',
    },
    {
      id: 'plant-6',
      prompt: 'You finish on a roller and go to the cabin. What do you do with the machine?',
      options: [
        'Leave it idling so it starts easily',
        'Park it clear of routes, make it safe, and take the key',
        'Leave the key in, because the site gate is shut',
        'Park it across the pedestrian route',
      ],
      correctIndex: 1,
      explanation:
        'Plant left with the keys in gets moved by people who are not trained for it. Park clear of walkways, make the machine safe, take the key, and report any defect before the next user.',
    },
    {
      id: 'plant-7',
      prompt: 'A dumper driver offers you a lift to the gate, standing on the step. What do you do?',
      options: [
        'Accept, if you hold the roll bar',
        'Refuse. Only ride where the machine has a proper seat for a passenger',
        'Accept, if the trip is under a minute',
        'Sit in the skip if it is empty',
      ],
      correctIndex: 1,
      explanation:
        'Steps, skips, and buckets are not seats. People fall from them into the wheels. Walk the pedestrian route, or ride only in a passenger seat you are allowed to use.',
    },
    {
      id: 'plant-8',
      prompt: 'You are not authorised on a forklift. The usual driver is late and a pallet is blocking the gate. What do you do?',
      options: [
        'Move it slowly in first gear',
        'Leave it and get an authorised driver',
        'Let a labourer steer while you use the levers',
        'Use it if a supervisor shouts instructions from the ground',
      ],
      correctIndex: 1,
      explanation:
        'Plant authorisation exists because these machines kill people when they are misused. Being late, or being talked through it, does not make you competent. Get the authorised driver.',
    },
  ],
};

export const electricalAndTools: TrainingTopic = {
  id: 'electrical-tools',
  title: 'Electrical Safety & Hand/Power Tools',
  summary:
    'Construction sites use 110 volt tools for a reason. Check leads, guards, and RCDs before you start, and treat overhead lines and buried cables as live.',
  notes: [
    'The usual site supply for tools is 110 volt, centre-tapped to earth, with yellow plugs. Do not bring a 230 volt domestic extension from home, and do not cut a plug off to make it fit.',
    'Check the case, the guard, the plug, and the lead before use. A cut sheath comes out of service. Tape is not a repair.',
    'Press the RCD test button. If it does not trip, do not use that circuit.',
    'Overhead lines can arc onto a boom or a scaffold tube without being touched. Barriers and goalposts go up before plant raises a jib near them.',
    'Lock off and tag out before anyone works as if a circuit is dead, and prove it dead with a tester. "Someone said it was off" is not isolation.',
    'Unplug a tool or remove the battery before you change a bit or a disk. Guards stay on. Use the disk the tool and the material are rated for.',
  ],
  flashcards: [
    {
      front: 'Why are site tool plugs yellow?',
      back: 'They are the 110 volt system used to reduce the severity of a shock.',
    },
    {
      front: 'The lead is nicked through to the copper. What now?',
      back: 'Take the tool out of use. Do not tape it and carry on.',
    },
    {
      front: 'What do you do before changing a drill bit?',
      back: 'Unplug the tool or remove the battery.',
    },
    {
      front: 'How close can a boom come to an overhead line?',
      back: 'Stay outside the exclusion zone. A line can arc without being touched.',
    },
  ],
  questions: [
    {
      id: 'electric-1',
      prompt: 'The only lead for a breaker is a 230 volt domestic reel. The site supply is 110 volt. What do you do?',
      options: [
        'Use the reel if the ground is dry',
        'Use the 110 volt site supply and a tool that matches it',
        'Cut the plug off and fit a yellow one',
        'Stand on a pallet so you are insulated',
      ],
      correctIndex: 1,
      explanation:
        'Sites use a reduced low-voltage system because a 230 volt shock outdoors, often in the wet, is far more dangerous. Do not adapt plugs and do not import a domestic reel. Get the right supply and the right tool.',
    },
    {
      id: 'electric-2',
      prompt: 'The sheath of a 110 volt drill lead is cut and you can see copper. What do you do?',
      options: [
        'Wrap it in insulating tape and finish the hole',
        'Take it out of use, mark it, and get it repaired or replaced',
        'Turn the nick uppermost so it stays dry',
        'Use it for short bursts only',
      ],
      correctIndex: 1,
      explanation:
        'A damaged sheath can leave a live conductor exposed, especially in the wet. Tape is not a repair. Mark the tool so nobody else picks it up, and get a competent person to deal with it.',
    },
    {
      id: 'electric-3',
      prompt: 'You are about to use a circuit protected by an RCD. What do you check?',
      options: [
        'That the RCD is painted yellow',
        'Press the test button. If it does not trip, do not use that supply',
        'That the cable feels warm',
        'Nothing. RCDs are tested once a year',
      ],
      correctIndex: 1,
      explanation:
        'The test button shows the device will trip. If it does not, it will not protect you. Report it and use a supply that passes the test.',
    },
    {
      id: 'electric-4',
      prompt: 'A telehandler is about to unload beneath overhead lines that have no goalposts. What should happen?',
      options: [
        'Drive slowly and keep the boom just under the wires',
        'Stop. Put the exclusion zone and barriers in place before any boom is raised near the lines',
        'Reverse under them, because the boom is lower that way',
        'Tip the load so the boom stays low for longer',
      ],
      correctIndex: 1,
      explanation:
        'An overhead line can arc onto a boom without being touched. Barriers, goalposts, and a route that keeps plant outside the exclusion zone are the controls. Judging the gap by eye from the cab is not.',
    },
    {
      id: 'electric-5',
      prompt: 'You need to change the disk on a grinder. What do you do first?',
      options: [
        'Keep the dead-man switch held in',
        'Unplug the tool or remove the battery, and wait until the disk has stopped',
        'Leave it plugged in so you can test the new disk quickly',
        'Wedge the guard open so the disk comes off more easily',
      ],
      correctIndex: 1,
      explanation:
        'A grinder that starts while you are changing the disk causes serious cuts. Isolate it first. The guard stays on for the work. Do not remove it to make the change easier and then leave it off.',
    },
    {
      id: 'electric-6',
      prompt: 'A carpenter asks you to take the guard off a circular saw because the cut is tight. What do you do?',
      options: [
        'Take it off for that one cut',
        'Refuse. The guard stays on, and the cut is planned so the saw can be used as it was designed',
        'Take it off if you wear gloves',
        'Take it off if the saw is 110 volt',
      ],
      correctIndex: 1,
      explanation:
        'Guards are there because blades cut fingers off. A tight cut is a reason to change the method, not to remove the guard. A lower voltage does not make an unguarded blade safe.',
    },
    {
      id: 'electric-7',
      prompt:
        'You have been told a distribution board is isolated, but there is no padlock and the tag is blank. What do you do?',
      options: [
        'Start drilling. They said it was off',
        'Do not treat it as dead until it is locked, tagged, and proved dead by a competent person',
        'Switch the main incomer off yourself',
        'Test it with the back of your hand',
      ],
      correctIndex: 1,
      explanation:
        'Anyone can switch an unlocked board back on. A lock and a tag show who isolated it and why. Proving dead is done with a tester, not with your hand. Do not start until the isolation is real.',
    },
    {
      id: 'electric-8',
      prompt: 'It starts raining while you are using a corded drill on an outside wall. What should you do?',
      options: [
        'Carry on. 110 volt tools are safe in any weather',
        'Stop if the tool, the lead, or you are getting wet, unless the equipment is suitable and the method allows it',
        'Wrap the plug in a plastic bag and carry on',
        'Stand in a puddle so you are earthed evenly',
      ],
      correctIndex: 1,
      explanation:
        'Water and electricity are a bad combination, including at 110 volts. If the tool or the lead is wet, or you are standing in water, stop. A plastic bag is not a weatherproof joint. Follow the method for outdoor use.',
    },
  ],
};

export const accidentReporting: TrainingTopic = {
  id: 'accident-reporting',
  title: 'Accident Reporting (RIDDOR), Near Misses & Environmental Protection',
  summary:
    'Report injuries and near misses when they happen. The company decides what must be sent to the HSE. Keep cement, silt, and fuel out of drains, and do not burn waste.',
  notes: [
    'Report every accident, every case of ill health linked to work, and every near miss. A near miss is the chance to fix the cause before someone is hurt.',
    'RIDDOR is the duty to report specified injuries, injuries that stop normal work for more than seven days, certain diseases, and dangerous occurrences. The responsible person at the company reports them to the HSE. You report them internally, straight away, so that can happen.',
    'After a serious incident, leave the scene as it is except for what you must do to help the injured person and stop a second accident.',
    'Concrete wash water and silt do not go down a road gully. Use the washout bay. Fuel bowsers and static plant sit in a bund or on a drip tray.',
    'Do not burn timber offcuts or plastic. Use the skips. Open burning produces harmful smoke and is not disposal.',
    'Do not cut hedges or trees because they are in the way of a scaffold. They may be protected, and nesting birds are protected. Ask first.',
  ],
  flashcards: [
    {
      front: 'What is a near miss?',
      back: 'An event that could have hurt someone or caused damage, but did not. Report it.',
    },
    {
      front: 'Who tells the HSE under RIDDOR?',
      back: 'The responsible person at the company. You still report the event on site straight away.',
    },
    {
      front: 'Where does mixer wash water go?',
      back: 'Into the designated washout, never down a road drain.',
    },
    {
      front: 'A generator is dripping fuel. What do you do?',
      back: 'Get a drip tray under it, keep the fuel out of drains, and report it.',
    },
  ],
  questions: [
    {
      id: 'riddor-1',
      prompt: 'A block falls from a scaffold and lands where you were standing a moment before. Nobody is hurt. What should you do?',
      options: [
        'Say nothing, because nobody was hit',
        'Report it as a near miss so the cause is fixed before the next block falls',
        'Kick the block aside and carry on',
        'Only report it if a manager saw it',
      ],
      correctIndex: 1,
      explanation:
        'A near miss is the warning. The next block may not miss. Reporting lets the site fix the loading, the edge protection, or the exclusion zone. It is still worth reporting when nobody was injured.',
    },
    {
      id: 'riddor-2',
      prompt: 'You cut your hand on site and it is more than a plaster job. What is your responsibility?',
      options: [
        'Decide yourself whether the HSE should be told',
        'Record it on site and tell your supervisor straight away, so the company can meet its duties, including RIDDOR if it applies',
        'Wait to see if it still hurts next month',
        'Only report it if you are on the books, not if you are labour-only',
      ],
      correctIndex: 1,
      explanation:
        'You report it internally. The company then decides whether it is reportable, for example if you cannot do your normal work for more than seven days. Hiding it leaves no record. Labour-only workers still use the site reporting system.',
    },
    {
      id: 'riddor-3',
      prompt: 'A serious injury has just happened and colleagues start sweeping the area. What should happen to the scene?',
      options: [
        'Clean it so the client does not see a mess',
        'Leave it as it is, apart from what you must do to help the injured person and make the area safe',
        'Move the tools back to where they should have been',
        'Photograph it only after it is tidy',
      ],
      correctIndex: 1,
      explanation:
        'The scene shows what happened. Move things only to treat someone or to prevent a second accident. Tidying first destroys that evidence. Photographs of the untouched scene are useful.',
    },
    {
      id: 'riddor-4',
      prompt: 'You are washing a cement mixer out at the end of the day. Where does the water go?',
      options: [
        'Down the nearest road gully',
        'Into the designated washout, not into a drain or onto ground that runs to a watercourse',
        'Across the pavement to dry',
        'Into a drain, if you add extra water first',
      ],
      correctIndex: 1,
      explanation:
        'Cement wash water is highly alkaline and kills life in rivers. Diluting it down a gully is still pollution. Use the washout the site has set up. Ask if you cannot find it.',
    },
    {
      id: 'riddor-5',
      prompt: 'A generator has no drip tray and there is a dark patch of fuel under it. What do you do?',
      options: [
        'Brush the stain so it looks even',
        'Stop the leak if you can do it safely, get a drip tray under it, keep it out of drains, and report it',
        'Hose the patch toward the silt fence',
        'Ignore it, because the generator is on hire',
      ],
      correctIndex: 1,
      explanation:
        'Fuel soaks into the ground and into drains. A drip tray is a basic control under static plant. Hired plant is still your problem while it is on the site. Do not hose fuel anywhere.',
    },
    {
      id: 'riddor-6',
      prompt: 'The skip is full, so someone lights a drum to burn timber offcuts and plastic. What do you do?',
      options: [
        'Add the plastic, because it burns hotter',
        'Stop it. Burning waste is not disposal. Use the skips',
        'Light it only after 6 pm',
        'Let it burn if the wind blows away from the houses',
      ],
      correctIndex: 1,
      explanation:
        'Open burning of construction waste makes harmful smoke, and plastic is particularly bad. It is not an allowed way to get rid of waste. Use the right skip, including a timber skip if the site recycles it.',
    },
    {
      id: 'riddor-7',
      prompt: 'A neighbour’s hedge is in the way of a scaffold lift and someone says to cut it back. What should happen first?',
      options: [
        'Cut it. The scaffold matters more',
        'Check before any cutting. Trees, hedges, and nesting birds can be protected',
        'Cut it at night',
        'Dig the roots out so it does not grow back',
      ],
      correctIndex: 1,
      explanation:
        'Protected trees, hedges, and nesting birds are a legal constraint. Damaging them can be an offence. Ask the supervisor before anyone picks up a saw.',
    },
    {
      id: 'riddor-8',
      prompt:
        'You twisted your ankle, told nobody, and could not do your normal work for ten days. Why is that a problem?',
      options: [
        'It is not a problem if you used your own ice pack',
        'The company has no record, cannot report an over-seven-day injury if one is due, and the trip hazard stays',
        'RIDDOR only applies to fractures',
        'Only near misses have to be reported',
      ],
      correctIndex: 1,
      explanation:
        'An injury that stops you doing your normal work for more than seven days can be reportable under RIDDOR. If you tell nobody, that report cannot be made, and the thing that tripped you is still there. Report injuries when they happen.',
    },
  ],
};
