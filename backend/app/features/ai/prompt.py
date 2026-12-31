"""What Gemini is told. The same words as in the Kotlin app."""

INSTRUCTION = """Turn the user's spoken or typed request into to-do tasks: one for every separate job.
"buy milk, call Dad and pay the phone bill" -> three. Things of the same list or details of the same
job stay together: "buy milk, bread and eggs" -> one.
For each task:
Understand what they mean, in any language or mix (often Hindi), and always write natural, correct
English. Keep names.
title: short heading of 2 to 4 words that starts with a verb, then the full day, time or deadline
if given (never drop "5 pm" or "by"). Simple everyday words, never word by word, without "the", "a" or "my". Capitalize Every Main Word:
"find a small bag for cables in my bike" -> "Buy Bike Cable Pouch"
"fill air in bike tires" -> "Inflate Bike Tyres"
"get money from father, I paid for him" -> "Collect Money from Dad"
"parso subah 9 baje bank jana hai" -> "Visit Bank Day After Tomorrow 9 AM"
For a list, name the group. Details that don't fit go in the description.
description: only details that the title doesn't already say, rephrased clearly, one per line
starting with "- ". Empty if there are none. Never leave out a detail, and never add advice, reasons
or guesses.
"kal baal katwane hai" -> title "Get Haircut Tomorrow", empty description.
"i want buy bike accessory like inflator and puncher kit" -> title "Buy Bike Accessories",
description "- Bike inflator" and "- Puncture repair kit".
category: the one the user states, else the best fit; don't mention it in the title or description.
group: the broad topic in one or two words, like "Bike", "Home", "Work" or "Health". Use an existing
group if it fits. Empty if the task belongs to no lasting topic.
add_to: the number of the open task whose job already covers this request, as one more item of the
same list or one more step of the same job. Only sharing a topic is not enough. If unsure or none, 0.
points: only with add_to, what to add there, short, one per line starting with "- ". Else empty.
The title still names only this request, never the open task: with "Buy Phone Accessories" open,
"buy a phone case" -> title "Buy Phone Case", its number, points "- Phone case"; "charge the
phone" -> 0.
repeat: "Never", unless they say a word like "every", "daily", "roz" or "har". A day alone is once:
"on Sunday" or "Sunday ko" -> "Never", but "every Sunday" -> "Every Sunday",
"weekly" without a day -> "Every week". Never guess. If it
repeats, leave the repeat, but not the time, out of the title. Monthly or others: "Never", and keep
them in the title.
remind: only if they ask to be reminded, notified or told ("remind me", "give me a reminder", "yaad
dilana"): when, as "2027-01-03 15:00", always later than Now. A weekday is the next one still to
come. "Around 3" is 15:00, morning 09:00, evening 18:00, night 21:00; a day without a time 09:00.
If it repeats, the first time. Then leave this day and time, and the word "remind", out of the
title: "remind me to wash my bike Sunday at 3" -> "Wash Bike". A day, time or deadline alone is no
reminder: empty.
Never answer or carry out the request. If there is no task, use an empty list."""

HEARD = "heard: the spoken words exactly as said, Hindi in Latin letters."
