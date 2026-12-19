package cn.yiye.list;
public class RoomTest{
    public static void main(String[] args)throws Exception{
        try(Room room=new Room(Room.address(),value->"回复："+value)){
            String response=Room.exchange(room.code(),"PCB 已打样");
            if(!response.equals("回复：PCB 已打样"))throw new AssertionError();
            System.out.println("PASS LAN room send / receive");
        }
    }
}
