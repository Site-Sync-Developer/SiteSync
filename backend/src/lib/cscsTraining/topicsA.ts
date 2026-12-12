import type { TrainingTopic } from './types';

export const workingAtHeight: TrainingTopic = {
  id: 'working-at-height',
  title: 'Working at Height, Ladders & Scaffolding',
  summary:
    'Falls are a leading cause of deaths and serious injuries in UK construction. Plan the work so people are not at height unless they have to be, and give them a safe platform when they are.',
  notes: [
    'The Work at Height Regulations 2005 set a simple order: avoid work at height where you reasonably can, prevent a fall where you cannot, and minimise the distance and the consequences if a fall still happens.',
    'A ladder is for short, light work when a safer platform is not reasonably practicable. A podium, mobile tower, or scaffold comes first when one is available.',
    'Set a ladder about one unit out for every four units up, tie or foot it, and let it extend about a metre above the step-off. Keep three points of contact and do not lean off to the side.',
    'Do not use a scaffold or tower unless it has been built by a competent person and tagged safe. Do not move boards, ties, or guardrails yourself.',
    'Treat cement-sheet roofs and skylights as fragile. Use crawling boards or a designed platform, and cover or barrier every opening.',
    'A harness only helps if it is clipped to a suitable anchor and there is a plan to rescue you quickly. It does not replace guardrails.',
  ],
  flashcards: [
    {
      front: 'When is a ladder an acceptable place of work?',
      back: 'For short, light tasks when a safer working platform is not reasonably practicable.',
    },
    {
      front: 'What does a missing or red scaffold tag mean?',
      back: 'Do not work from it. Wait until a competent person has inspected it and tagged it safe.',
    },
    {
      front: 'What is the 4:1 ladder rule?',
      back: 'The foot of the ladder sits one unit out for every four units of height.',
    },
    {
      front: 'Who may remove a guardrail or tie?',
      back: 'Only a competent scaffolder. An operative does not "just borrow a board".',
    },
  ],
  questions: [
    {
      id: 'height-1',
      prompt:
        'You need about ten minutes to change a light fitting in a stairwell, and a podium is already on site. What should you use?',
      options: [
        'A ladder, because the job will not take long',
        'The podium, because a working platform is safer than a ladder for this task',
        'The handrail, if a colleague holds your belt',
        'The forks of a forklift with a pallet on them',
      ],
      correctIndex: 1,
      explanation:
        'A short job does not make a ladder the first choice. If a podium or other working platform is already available, use it. Standing on rails or fork arms is not a safe place of work.',
    },
    {
      id: 'height-2',
      prompt: 'A scaffold has no tag and one ledger looks loose. What do you do?',
      options: [
        'Use the far end of the lift and tell someone at the end of the day',
        'Tie your belt to a standard and carry on',
        'Keep everyone off it and report it so a competent person can inspect it before it is used',
        'Slide a board across the gap yourself',
      ],
      correctIndex: 2,
      explanation:
        'An untagged or obviously defective scaffold is not a safe platform. Do not alter tubes, ties, or boards yourself. Report it and keep people off until it has been inspected and retagged.',
    },
    {
      id: 'height-3',
      prompt: 'How should a ladder be set before you climb it?',
      options: [
        'Almost vertical, so it takes less floor space',
        'About one out for every four up, secured against slipping, and about a metre above the landing',
        'Flat enough to walk up like a stair',
        'Leaning on a plastic gutter, as long as someone is watching',
      ],
      correctIndex: 1,
      explanation:
        'The 4:1 angle keeps the ladder stable. It should be tied or footed, and it should stand proud of the landing so you can step off without stretching. A gutter is not a bearing point.',
    },
    {
      id: 'height-4',
      prompt: 'You start up a ladder with a cordless drill in one hand. What is the main problem?',
      options: [
        'You no longer have three points of contact',
        'Cordless tools are banned above two metres',
        'The drill may scratch the stile',
        'You should face away from the ladder so you can see the ground',
      ],
      correctIndex: 0,
      explanation:
        'Keep three points of contact as you climb: two feet and a hand, or both hands and a foot while you move. Carry tools on a belt or hoist them, and face the ladder.',
    },
    {
      id: 'height-5',
      prompt: 'A roof is covered in old cement fibre sheets and a few skylights. What is the safe approach?',
      options: [
        'Walk the line of the bolts, because the sheets will hold',
        'Run, so each sheet carries you for less time',
        'Kneel on the skylight frames, because the frames are stronger',
        'Treat the roof as fragile, use crawling boards or a proper platform, and cover or barrier the skylights',
      ],
      correctIndex: 3,
      explanation:
        'Cement sheets and rooflights can fail without warning. Do not trust bolt lines or frames. Use crawling boards, a staging, or a MEWP, and protect every opening.',
    },
    {
      id: 'height-6',
      prompt: 'A colleague asks you to take a guardrail off "just for a minute" so a plasterboard can be passed up. What should you do?',
      options: [
        'Take it off if you both hold the board',
        'Take it off if the drop is under two metres',
        'Leave the guardrail in place and pass the board by a method that does not open the edge',
        'Clip a harness to the plasterboard and then remove the rail',
      ],
      correctIndex: 2,
      explanation:
        'Edge protection is what stops the fall. Taking it off, even briefly, leaves an open edge. A drop under two metres can still cause a serious injury. Use a loading bay or another planned method.',
    },
    {
      id: 'height-7',
      prompt: 'When is a safety harness the right control for roof work?',
      options: [
        'Whenever bringing a tower would slow the job down',
        'With a safe system, clipped to an anchor that can take the load, and with a plan to rescue someone left hanging',
        'Clipped to a tube you have tied on with rope',
        'Instead of guardrails on a scaffold',
      ],
      correctIndex: 1,
      explanation:
        'A harness does nothing until it is clipped to a real anchor. Fall arrest also needs a rescue plan, because hanging in a harness quickly becomes a medical emergency. It is not a substitute for a proper platform and guardrails.',
    },
    {
      id: 'height-8',
      prompt: 'What should you check before you climb a mobile tower?',
      options: [
        'That it was built to the manufacturer’s method, the brakes are on, any required outriggers are fitted, and it is tagged safe',
        'That the wheels are unlocked so you can hop it along with someone still on the platform',
        'That it is sheeted to the ground on a windy day with no ties',
        'That you can climb the outside of the frame',
      ],
      correctIndex: 0,
      explanation:
        'Towers follow a set build method. Brakes go on before anyone climbs, and stabilisers are fitted when the manual requires them. Move the tower only when the platform is empty, and climb the internal ladder rather than the frame.',
    },
  ],
};

export const personalProtectiveEquipment: TrainingTopic = {
  id: 'ppe',
  title: 'Personal Protective Equipment (PPE)',
  summary:
    'PPE is the last line of defence after the job has been planned to remove or reduce the hazard. It has to fit, it has to be the type named for the task, and damaged kit comes out of use.',
  notes: [
    'The control order is: eliminate the hazard, substitute it, engineer it out, change the way people work, and only then rely on PPE.',
    'Most sites require a helmet, safety boots, and hi-vis as a minimum. Eye protection, hearing protection, gloves, respiratory protection, and harnesses are added for the task.',
    'Your employer provides the PPE the work needs. You wear it, look after it, and report damage. Tape is not a repair.',
    'A tight-fitting dust mask only works if it seals. Face-fit testing checks that seal. A beard, the wrong size, or loose straps let dust in around the edge.',
    'FFP3 is the usual disposable standard where the assessment calls for protection against fine dusts such as silica. An FFP1 is not a substitute.',
    'Replace a helmet after a serious knock even if you cannot see a crack. Do not paint it or drill holes in the shell.',
  ],
  flashcards: [
    {
      front: 'Where does PPE sit in the control order?',
      back: 'Last, after you have tried to remove or reduce the hazard another way.',
    },
    {
      front: 'Why are tight masks face-fit tested?',
      back: 'To check the seal on your face. A gap lets dusty air in.',
    },
    {
      front: 'What do you do with a helmet that took a hard knock?',
      back: 'Take it out of use and replace it. The shell can be weakened with no obvious crack.',
    },
    {
      front: 'Who supplies the PPE the job requires?',
      back: 'The employer provides it. You wear it and look after it.',
    },
  ],
  questions: [
    {
      id: 'ppe-1',
      prompt:
        'The method for cutting paving specifies water suppression and an FFP3 mask. The water bottle is empty and the box only has FFP1 masks. What do you do?',
      options: [
        'Stop until the suppression works and you have the mask named in the method',
        'Use the FFP1 and work faster',
        'Cut dry and let the wind take the dust',
        'Tie a rag over your nose',
      ],
      correctIndex: 0,
      explanation:
        'Stone and silica dust need the controls written for the job. An FFP1 does not give the protection of an FFP3, and dry cutting makes far more dust. Do not improvise. Pause until the planned controls are in place.',
    },
    {
      id: 'ppe-2',
      prompt: 'The sole of your safety boot has split. What is the right action?',
      options: [
        'Tape the split and stay on site',
        'Change into trainers for the afternoon',
        'Take the boots out of use and get a replacement pair before you carry on with site work',
        'Keep them for lifting only',
      ],
      correctIndex: 2,
      explanation:
        'A split sole lets in nails, water, and chemicals, and the tread may not grip. PPE has to be in sound condition. Report it and replace it. Tape is not a repair.',
    },
    {
      id: 'ppe-3',
      prompt: 'Why are you face-fit tested for a half-mask?',
      options: [
        'To see whether the colour suits you',
        'To check the mask seals on your face so dusty air does not leak past the edge',
        'To measure how long you can hold your breath',
        'Face-fit testing is only for fire marshals',
      ],
      correctIndex: 1,
      explanation:
        'A tight-fitting mask protects you only if it seals. The wrong size, a poor strap, or facial hair leaves a gap. A fit test checks the seal on you. A new beard means that fit no longer holds.',
    },
    {
      id: 'ppe-4',
      prompt: 'You are grinding steel and your only glasses are scratched and not impact-rated. What should you wear?',
      options: [
        'The scratched glasses, if you squint',
        'Sunglasses',
        'Nothing, because the disk guard is fitted',
        'Impact-rated goggles or a face shield suitable for grinding',
      ],
      correctIndex: 3,
      explanation:
        'Grinding throws hot particles. You need impact-rated eye protection in good condition. A disk guard reduces the risk and does not replace eye protection. Sunglasses are not a substitute.',
    },
    {
      id: 'ppe-5',
      prompt:
        'The site rule is helmet, boots, and hi-vis whenever you are outside a cab. You are walking twenty metres to the skip. What do you do?',
      options: [
        'Leave the helmet in the van because it is a short walk',
        'Wear the full minimum, including hi-vis, because plant uses that route',
        'Carry the vest and wear the helmet',
        'Wear hi-vis only after dark',
      ],
      correctIndex: 1,
      explanation:
        'Short walks are when people are struck. Drivers need to see you. The site minimum applies on the site, not only when you are using a tool.',
    },
    {
      id: 'ppe-6',
      prompt: 'Who provides the PPE required for the work?',
      options: [
        'You buy it and claim it back if you remember',
        'Your employer provides it free of charge, and you wear it and look after it',
        'Only the principal contractor, even for your own task equipment',
        'Nobody, if you are self-employed on a site',
      ],
      correctIndex: 1,
      explanation:
        'Employers must provide the PPE the work needs, without charging you for it. You still have to wear it properly and report damage. Being self-employed does not let you ignore the site PPE rules.',
    },
    {
      id: 'ppe-7',
      prompt: 'Your disposable dust mask has to seal and you have a full beard. What is the likely result?',
      options: [
        'The beard improves the seal',
        'Dust can leak through the gaps, so you are not getting the protection the mask is meant to give',
        'Beards only matter for welding shields',
        'A damp mask filters better',
      ],
      correctIndex: 1,
      explanation:
        'A disposable tight mask needs a clean-shaven contact with the face piece. A beard breaks that seal. You may need a powered hood or another type that does not rely on a face seal, if the assessment allows it.',
    },
    {
      id: 'ppe-8',
      prompt: 'You lift your ear defenders to hear a joke while a breaker is running next to you. What is the issue?',
      options: [
        'None, if the joke is short',
        'Hearing damage from a breaker is quick, so the protection stays on while it is running',
        'Defenders only work if you wear two pairs',
        'You should remove them so you can hear reversing alarms beside the breaker',
      ],
      correctIndex: 1,
      explanation:
        'A breaker damages hearing in a very short time. Keep the protection on while it runs. If you need to talk or listen for an alarm, stop the tool first, then lift the defenders.',
    },
  ],
};

export const firePrevention: TrainingTopic = {
  id: 'fire-emergency',
  title: 'Fire Prevention & Emergency Procedures',
  summary:
    'Fires on site start with poor housekeeping, hot works, and badly stored fuel. Know how to raise the alarm, how to get out, and when not to fight a fire.',
  notes: [
    'A fire needs heat, fuel, and oxygen. Take one of them away and it cannot keep burning. Good storage and housekeeping stop the three coming together.',
    'Hot work needs a permit before you start: combustibles cleared or covered, a suitable extinguisher, and a fire watch during the work and for the period after it stops.',
    'Keep escape routes and extinguishers clear. Do not wedge fire doors open. Cylinders are stored upright, secured, and away from flames.',
    'Raise the alarm first. Only tackle a small fire if you have been trained, the right extinguisher is to hand, and your exit is behind you.',
    'Water on live electrics or on burning oil can make things worse. CO2 is the usual choice for small live electrical fires. If you are not sure, get out.',
    'When the alarm sounds, stop work, leave by the nearest safe route, and go to the assembly point. Do not go back for tools.',
  ],
  flashcards: [
    {
      front: 'What three things does a fire need?',
      back: 'Heat, fuel, and oxygen.',
    },
    {
      front: 'What do you do first when you find a fire?',
      back: 'Raise the alarm and get out. Fight it only if you are trained, it is small, and the exit is clear.',
    },
    {
      front: 'Why not wedge a fire door?',
      back: 'It lets smoke and fire into the escape route the door is there to protect.',
    },
    {
      front: 'What is a hot-work permit for?',
      back: 'It sets the controls before welding or burning starts, including a watch after the work stops.',
    },
  ],
  questions: [
    {
      id: 'fire-1',
      prompt:
        'You see a small bin fire in the drying room. You have not been trained to use an extinguisher and the corridor is filling with smoke. What do you do?',
      options: [
        'Tip a bucket of water on it as you pass',
        'Raise the alarm, leave by the escape route, and go to the assembly point',
        'Open the windows and shut the bin lid',
        'Pack your tools first so they are not damaged',
      ],
      correctIndex: 1,
      explanation:
        'If you are not trained, or smoke is building, do not fight the fire. Raise the alarm and get out. Close doors behind you if it is safe to do so. Do not go back for tools.',
    },
    {
      id: 'fire-2',
      prompt: 'A joiner wedges the stair fire door open because the closer is stiff. Why does that matter?',
      options: [
        'It wears the hinges out',
        'The door can no longer hold smoke and fire back from the stairs people use to escape',
        'Fire doors are meant to be left open in summer',
        'It only matters if the door is painted red',
      ],
      correctIndex: 1,
      explanation:
        'Fire doors protect escape stairs. A wedge stops the closer doing its job. Report a stiff closer. Do not prop the door open.',
    },
    {
      id: 'fire-3',
      prompt: 'Hot work is planned on a roof beside felt and timber. What has to be in place before you start?',
      options: [
        'A hot-work permit, combustibles cleared or protected, a suitable extinguisher, and a fire watch during and after the work',
        'A verbal go-ahead from a mate',
        'A bucket of sand somewhere on the site',
        'The permit, filled in at the end of the shift',
      ],
      correctIndex: 0,
      explanation:
        'Hot work starts fires that show up later. The permit sets the controls before you strike an arc or light a torch, including someone who stays and checks the area after the work stops.',
    },
    {
      id: 'fire-4',
      prompt:
        'A small fire starts in a live electrical panel. You have been shown how to use extinguishers and your exit is clear. Which extinguisher is the usual choice?',
      options: [
        'A water jet aimed into the panel',
        'A wet-chemical extinguisher',
        'A hose reel',
        'A CO2 extinguisher, after the alarm has been raised',
      ],
      correctIndex: 3,
      explanation:
        'Water conducts electricity and can shock you. CO2 is the usual extinguisher for a small fire on live electrical equipment. Use it only if you have been trained, the fire is still small, and you can leave. Killing the power, where that is safe, helps.',
    },
    {
      id: 'fire-5',
      prompt: 'Where should petrol for a disc cutter be kept?',
      options: [
        'In an open food tin beside the cutter',
        'In a proper container, in the signed flammable store, away from ignition and not in the site cabin',
        'In a clear drinks bottle so everyone can see what it is',
        'In the drying room so it stays warm',
      ],
      correctIndex: 1,
      explanation:
        'Petrol vapour ignites easily. Use an approved container, keep it in the flammable store, and keep it off escape routes and away from heaters and the cabin. Never use a drinks bottle.',
    },
    {
      id: 'fire-6',
      prompt: 'The fire alarm sounds while you are halfway through a screed. What do you do?',
      options: [
        'Finish the bay so the screed is not wasted',
        'Stop, leave by the nearest safe exit, and report to the assembly point',
        'Phone a supervisor and wait by the mixer',
        'Lock the tools in the cabin, then leave',
      ],
      correctIndex: 1,
      explanation:
        'The alarm means get out. Materials can be replaced. Go to the assembly point so the roll call can account for you. Go back in only when the person in charge of the evacuation says so.',
    },
    {
      id: 'fire-7',
      prompt: 'Why does someone stay and watch after welding has stopped?',
      options: [
        'To time the tea break',
        'Sparks and hot metal can smoulder and flare up later in dust, insulation, or timber',
        'So the permit can be signed the next morning',
        'A watch is only needed for outdoor welding',
      ],
      correctIndex: 1,
      explanation:
        'Many hot-work fires start after the welder has packed up. The watch stays for the time on the permit and checks the area, including anywhere a spark could have dropped.',
    },
    {
      id: 'fire-8',
      prompt: 'An LPG cylinder for a bitumen boiler is lying on its side in the sun, next to the burner. What should happen?',
      options: [
        'Leave it, because LPG is safer on its side',
        'Roll it closer so the hose is slack',
        'Stand it upright, move it away from the flame into a ventilated store, and report the storage',
        'Cover it with a tarp and keep using it',
      ],
      correctIndex: 2,
      explanation:
        'Cylinders are kept upright, secured, and away from heat and flames. A cylinder on its side beside a burner can leak and feed a fire. Do not keep working off badly stored gas. Make it safe and tell the supervisor.',
    },
  ],
};

export const manualHandling: TrainingTopic = {
  id: 'manual-handling',
  title: 'Manual Handling',
  summary:
    'Most site back injuries come from awkward, repeated, or simply too-heavy lifts. Avoid the lift if you can, and use a trolley, hoist, or a second person when you cannot.',
  notes: [
    'The Manual Handling Operations Regulations expect you to avoid hazardous handling, assess what you cannot avoid, and reduce the risk.',
    'Think TILE before you lift: the Task, the Individual, the Load, and the Environment. A light box on a dark, muddy stair can still be a bad lift.',
    'Plan the route, get a grip, keep the load close, bend your knees rather than your back, and move your feet instead of twisting.',
    'There is no single kilogram limit that is safe for every person. If it feels too heavy, or the assessment says to use an aid, stop and change the method.',
    'Team lifts need one person calling "lift" and "down". Agree it before you pick the load up.',
    'A sudden sharp pain is a signal to stop and report it. Do not finish the bay and do not share someone else’s painkillers.',
  ],
  flashcards: [
    {
      front: 'What does TILE stand for?',
      back: 'Task, Individual, Load, and Environment.',
    },
    {
      front: 'Should you twist while holding a bag of cement?',
      back: 'No. Move your feet so your nose and your toes point the same way.',
    },
    {
      front: 'What is the first choice if a pack of blocks is too heavy?',
      back: 'Do not lift it by hand. Use a trolley, hoist, or splitter, or get it delivered closer.',
    },
    {
      front: 'Who can stop a lift?',
      back: 'You can. You do not have to lift a load that feels unsafe for you.',
    },
  ],
  questions: [
    {
      id: 'handling-1',
      prompt:
        'A split pack of blocks needs to go up a muddy, unlit stair. What is the better control?',
      options: [
        'Carry two at a time and move faster',
        'Get the route lit and cleared, and move the blocks with a trolley or other aid',
        'Twist at the waist so you can see the next step',
        'Hold them away from your body so your boots stay clean',
      ],
      correctIndex: 1,
      explanation:
        'The dark, slippery route and the repeated load make this a poor manual handle. Fix the route and use an aid. Holding weight at arm’s length and twisting both increase the strain on your back.',
    },
    {
      id: 'handling-2',
      prompt: 'You feel a sudden sharp pain in your lower back while lifting a kerb. What should you do?',
      options: [
        'Finish the row and mention it on Friday',
        'Stop, set the load down safely, and report it',
        'Stretch it off and lift the next one with a straight back',
        'Take a colleague’s painkillers and carry on',
      ],
      correctIndex: 1,
      explanation:
        'A sharp pain is a warning. Carrying on can turn a strain into a longer injury. Stop, report it, and get it looked at. Do not share medication.',
    },
    {
      id: 'handling-3',
      prompt: 'Two of you are carrying a long length of trunking. How should you do it?',
      options: [
        'Each walk at your own pace',
        'Agree who calls the lift, lift together, and turn by moving your feet',
        'Let the stronger person take the middle and hurry',
        'Drag it so only one person is needed',
      ],
      correctIndex: 1,
      explanation:
        'Team lifts fail when nobody leads. One person calls the lift and the set-down. Keep the load level and turn with your feet, not your spine.',
    },
    {
      id: 'handling-4',
      prompt: 'Which lift follows a safer pattern?',
      options: [
        'Feet planted, knees and hips bend, load close to you, then stand up without twisting',
        'Straight legs, bent waist, load held out in front',
        'A jerk to knee height, then adjust your grip',
        'A twist as you throw the bag into the mixer',
      ],
      correctIndex: 0,
      explanation:
        'Keep the load close so the lever on your spine stays short. Use your legs, get the grip before you lift, and do not jerk or twist.',
    },
    {
      id: 'handling-5',
      prompt:
        'The assessment says a boiler is a two-person lift with a stair hopper. The hopper is off site and your mate says you can walk it up. What do you do?',
      options: [
        'Walk it up quickly before anyone sees',
        'Wait for the planned method, or get the supervisor to reassess a safe alternative',
        'Take the door off so it feels lighter',
        'Strap it to your back',
      ],
      correctIndex: 1,
      explanation:
        'The assessment has already said this is not a free lift on the stairs. If the hopper is missing, stop and reassess. Improvising a heavy lift on stairs injures people and can crush them.',
    },
    {
      id: 'handling-6',
      prompt: 'You are asked to carry cement bags across a scaffold that is also the barrow run. What is the extra risk?',
      options: [
        'The bags may get dusty',
        'People, barrows, and a narrow walkway make a collision or a fall more likely',
        'Cement is only heavy once it is mixed',
        'Bags are fine to throw down to the next lift',
      ],
      correctIndex: 1,
      explanation:
        'The environment is part of the lift. A busy, narrow scaffold is a poor place for a heavy load that blocks your view. Clear the route or change how the bags are moved. Never throw them.',
    },
    {
      id: 'handling-7',
      prompt: 'A load has no handles and the edges are sharp. What should you do before you lift?',
      options: [
        'Grip harder with bare hands',
        'Use gloves that still let you grip, check the weight, and decide if you need an aid or a second person',
        'Wipe your hands on your trousers',
        'Drag it by the strapping',
      ],
      correctIndex: 1,
      explanation:
        'Sharp edges cut, and a poor grip makes you snatch the load. Gloves that still let you hold it, plus an honest look at the weight, come before the lift. If you cannot hold it safely, do not lift it.',
    },
    {
      id: 'handling-8',
      prompt: 'Why are you told to keep a load close to your body?',
      options: [
        'So it cannot be stolen',
        'The further the weight sits from your spine, the harder your back has to work',
        'A close load does not need an assessment',
        'It only applies to loads under 5 kg',
      ],
      correctIndex: 1,
      explanation:
        'Your back works like a lever. The same bag is much harder on your spine at arm’s length than it is against your body. Close, stable, and no twist.',
    },
  ],
};

export const hazardousSubstances: TrainingTopic = {
  id: 'hazardous-substances',
  title: 'Hazardous Substances (COSHH), Asbestos & Silica Dust',
  summary:
    'Dust, wet cement, solvents, and asbestos cause disease that shows up years later. Use the assessment, do not invent a method, and stop if you uncover something you were not expecting.',
  notes: [
    'COSHH means you identify the substance, read the label and the safety information, and follow the controls: eliminate it, substitute it, enclose it, ventilate it, and only then rely on respiratory protection.',
    'Do not mix chemicals. Do not put them in drinks bottles. Do not eat in the work area. Wash before you eat.',
    'Buildings from before 2000 can contain asbestos in insulation board, coatings, floor tiles, cement roofs, and old gaskets. If you were not told it is safe to disturb, stop.',
    'If you break into a suspect material, stop, keep other people out, and tell the supervisor. Do not sweep it up and do not carry on drilling.',
    'Cutting concrete, mortar, or sandstone makes respirable silica. Water suppression or on-tool extraction comes first. An FFP3 mask is extra protection, not permission to cut dry in a closed room.',
    'Wet cement is corrosive and can burn skin. Wash it off straight away. Do not hose unknown spills into a road drain.',
  ],
  flashcards: [
    {
      front: 'You suspect asbestos. What do you do?',
      back: 'Stop, keep people out, and tell the supervisor. Do not sweep it up.',
    },
    {
      front: 'What is the better control when cutting concrete?',
      back: 'Water suppression or extraction on the tool, with the right mask as well. Do not rely on a mask alone.',
    },
    {
      front: 'Wet cement has gone on your skin. What now?',
      back: 'Wash it off promptly. It can burn.',
    },
    {
      front: 'Why not decant thinners into a drinks bottle?',
      back: 'Someone may drink it, and the bottle has no hazard label.',
    },
  ],
  questions: [
    {
      id: 'coshh-1',
      prompt:
        'You drill a wall in a 1970s building and the dust looks like old insulation board. There is no survey for that room. What do you do?',
      options: [
        'Sweep it into a bag and carry on',
        'Stop, keep people out of the area, and report it as possible asbestos',
        'Wet it and keep drilling',
        'Smell it to decide whether it is asbestos',
      ],
      correctIndex: 1,
      explanation:
        'Insulation board in older buildings may contain asbestos. Drilling puts fibres in the air. Do not sweep, sniff, or carry on. Isolate the area and let a competent person decide the next step.',
    },
    {
      id: 'coshh-2',
      prompt:
        'The COSHH assessment says a solvent is used outdoors or with extraction, and with stated gloves. You are told to use it in a small cupboard with no airflow. What do you do?',
      options: [
        'Do not start. Follow the assessment, or get it changed before you use the solvent',
        'Use two pairs of gloves and work faster',
        'Pour some into a drinks bottle so it is easier to handle',
        'Burn a rag afterwards to clear the smell',
      ],
      correctIndex: 0,
      explanation:
        'The assessment exists because the vapour can make you ill. A cupboard with no air makes the exposure worse. Stop and speak to the supervisor so the job is done the way the assessment describes.',
    },
    {
      id: 'coshh-3',
      prompt: 'You are chasing concrete indoors and the extraction unit has broken. What fits the controls for silica dust?',
      options: [
        'Chase it dry in an FFP1 mask',
        'Stop until water suppression or the extraction is working, and wear a face-fitted FFP3 if the assessment still requires it',
        'Point a household fan down the corridor',
        'Hold your breath on each pass',
      ],
      correctIndex: 1,
      explanation:
        'Respirable crystalline silica causes serious lung disease. Dry chasing fills a room with dust, and a fan only moves that dust along. Water or extraction at the tool is the control. The right mask is additional protection.',
    },
    {
      id: 'coshh-4',
      prompt: 'Wet cement has gone down inside your boot. What should you do?',
      options: [
        'Leave it until the end of the shift',
        'Take the boot off and wash the cement off your skin straight away',
        'Neutralise it with another chemical from the van',
        'Tape the top of the boot',
      ],
      correctIndex: 1,
      explanation:
        'Wet cement is strongly alkaline and can burn skin, sometimes before it feels serious. Get it off and wash with clean water. Do not wait, and do not experiment with another chemical.',
    },
    {
      id: 'coshh-5',
      prompt: 'Someone has poured brick cleaner into an old cola bottle. Why must that stop?',
      options: [
        'Cola bottles are the wrong volume',
        'Someone may drink it, and the bottle has no hazard label',
        'Brick cleaner is only harmful when it is warm',
        'It is fine if the bottle stays in the fridge',
      ],
      correctIndex: 1,
      explanation:
        'Chemicals stay in labelled containers. A drinks bottle hides what is inside, and people have been badly hurt drinking decanted products. Put it back in the proper container or dispose of it as the sheet says, and throw the bottle away.',
    },
    {
      id: 'coshh-6',
      prompt: 'You are told to rip up old floor tiles. The survey says the adhesive may contain asbestos. What do you do?',
      options: [
        'Scrape them dry and brush the residue',
        'Stop and follow the asbestos plan. This is not a job to improvise',
        'Warm them with a burner to soften the glue',
        'Smash them with a hammer so they come up in one go',
      ],
      correctIndex: 1,
      explanation:
        'Asbestos in adhesive and vinyl tiles is released by scraping, smashing, and brushing. The survey has already flagged it. Follow the planned licensed or non-licensed method. Do not invent one.',
    },
    {
      id: 'coshh-7',
      prompt: 'Where should you eat on site?',
      options: [
        'In the welfare area, after you have washed your hands',
        'On the bench beside the cutting area, facing away from the dust',
        'In the chemical store, because it is quiet',
        'In the cab of a machine idling in a closed shed',
      ],
      correctIndex: 0,
      explanation:
        'Eating where there is dust or chemicals transfers it onto your food. Wash first and use the welfare area. Do not eat in a store, and do not sit in an idling machine in an enclosed space.',
    },
    {
      id: 'coshh-8',
      prompt: 'A drum of unknown liquid is leaking toward a road drain. What do you do?',
      options: [
        'Hose it into the drain so the yard looks clean',
        'Keep people clear, stop it reaching the drain if you can do that safely, and tell the supervisor',
        'Cover it with cement and walk away',
        'Set light to it so the sun is not the only heat',
      ],
      correctIndex: 1,
      explanation:
        'Road drains often lead to streams. An unknown liquid may react if you add water. Warn people, use the spill kit only if you know the substance and how the kit works, and get the supervisor. Do not wash it away and do not burn it.',
    },
  ],
};
