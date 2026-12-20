# Demonstrate a change without restarting anything

Use the separate Week 2 app. Keep **Blocks** open in one tab and
**Intelligence → Synchronization** in a second. Note the version and block count.
Use only synthetic values. This exercise writes real demo commits.

1. Ask **Who owns 10.90.20.42?** Confirm the proposed /24 is unused in Blocks.
   If that range is already in use, choose a different empty training range
   and adjust the questions. Never edit an existing allocation for this exercise.
2. In Blocks choose **Add block**. Enter 10.90.20.0/24, name GPU training,
   state used, site Azure West and owner team Demo Compute. Enter a description
   such as "Temporary accelerator lab for the training class".
3. Review and commit with the message "Reserve the accelerator lab for Week 2".
   The pending form alone creates no outbox event. After committing, watch the
   new commit appear. Wait for Synchronized and one more published block.
4. Ask the same IP question and inspect the owner and site. Search for the
   host in **Knowledge Graph**. Open the allocation and follow the commit.
5. Change only the owner of your training block to Demo Platform. Commit with
   a reason. Both block counts will stay unchanged. The version and the
   ownership relationship should change. Ask **What changed for 10.90.20.0/24?**
6. If you are finished, confirm the block is still your own and has no children.
   Remove just that training allocation and commit the removal. Check the
   current lookup and then ask **What was 10.90.20.0/24 previously used for?**
   The historical allocation should remain accessible.

The automated [mutation test](../../tests/live_sync.py) uses another range and
also checks rollback, indirect reparenting, bulk changes and cascade deletion.
