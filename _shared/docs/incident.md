# FieldCo Jobs: the first field pilot

FieldCo sends HVAC technicians to customers' homes. The new app lets a technician record a job offline (basements,
lifts, plant rooms have no signal): **start** the job, **add parts** used, **complete** it. The app queues these and
syncs them. A coding assistant wrote the sync engine in a day; it passed review, the given tests and a week of QA on
simulators with stable Wi-Fi. Three depots and 40 technicians piloted it for two weeks. The support team reported:

1. **Customers invoiced twice.** 14 jobs show two `complete` events. Every one was a technician in a lift or
   underground car park when the request left: the server stored it, the answer was lost, and the app sent it again.
2. **Out of order.** After a patchy morning, a job's `complete` reached the server before its `start` (409), and
   was retried while the technician thought it was done. In another case one job that kept failing seemed to hold up
   the technician's other jobs.
3. **Dead batteries by noon.** Phones with the app installed were at 38% by midday and Android listed FieldCo as the
   top battery user, although the technicians were mostly idle or offline. The app was waking the radio every 30 s,
   all day, whether or not there was anything to send or any signal to send it on.

Nothing here fails on a simulator, in a unit test of one request, or in a quick code review: each needs the clock or
the radio to go wrong at the wrong moment.
